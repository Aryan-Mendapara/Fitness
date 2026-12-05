<?php
declare(strict_types=1);

session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => false, 'httponly' => true, 'samesite' => 'Lax']);
session_start();
require __DIR__ . '/config.php';

$method = $_SERVER['REQUEST_METHOD'];
$body = requestBody();
$action = cleanString($_GET['action'] ?? $body['action'] ?? '');
$db = database();

function fetchRows(PDO $db, string $table): array
{
    $allowed = ['users', 'plans', 'trainers', 'services', 'facilities', 'payments'];
    if (!in_array($table, $allowed, true)) return [];
    return $db->query("SELECT * FROM `{$table}` ORDER BY created_at DESC")->fetchAll();
}

function requireAdmin(): void
{
    if (empty($_SESSION['admin_id'])) jsonResponse(['success' => false, 'message' => 'Admin login required.'], 401);
}

try {
    if ($method === 'POST' && $action === 'register') {
        validateRequired($body, ['email', 'password']);
        $email = strtolower(cleanString($body['email'], 190));
        $password = (string) ($body['password'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) jsonResponse(['success' => false, 'message' => 'Use a valid email and a password of at least 6 characters.'], 422);
        $statement = $db->prepare('SELECT id FROM users WHERE email = ?');
        $statement->execute([$email]);
        if ($statement->fetch()) jsonResponse(['success' => false, 'message' => 'This email is already registered.'], 409);
        $statement = $db->prepare('INSERT INTO users (name, email, password_hash, joined) VALUES (?, ?, ?, CURDATE())');
        $statement->execute(['FITNESS Member', $email, password_hash($password, PASSWORD_DEFAULT)]);
        jsonResponse(['success' => true, 'message' => 'Registration successful.', 'id' => (string) $db->lastInsertId()]);
    }

    if ($method === 'POST' && in_array($action, ['login', 'admin_login'], true)) {
        validateRequired($body, ['email', 'password']);
        $table = $action === 'admin_login' ? 'admins' : 'users';
        $statement = $db->prepare("SELECT * FROM {$table} WHERE email = ?");
        $statement->execute([strtolower(cleanString($body['email'], 190))]);
        $account = $statement->fetch();
        if (!$account || !password_verify((string) $body['password'], (string) $account['password_hash'])) jsonResponse(['success' => false, 'message' => 'Invalid email or password.'], 401);
        if ($action === 'admin_login') {
            $_SESSION['admin_id'] = $account['id'];
            jsonResponse(['success' => true, 'admin' => ['id' => $account['id'], 'name' => $account['name'], 'email' => $account['email']]]);
        }
        $_SESSION['user_id'] = $account['id'];
        jsonResponse(['success' => true, 'user' => ['id' => $account['id'], 'email' => $account['email']]]);
    }

    if ($method === 'POST' && $action === 'logout') {
        $_SESSION = [];
        session_destroy();
        jsonResponse(['success' => true]);
    }
    if ($method === 'GET' && $action === 'session') jsonResponse(['success' => true, 'loggedIn' => !empty($_SESSION['user_id']), 'adminLoggedIn' => !empty($_SESSION['admin_id'])]);

    if ($method === 'POST' && $action === 'membership_checkout') {
        validateRequired($body, ['name', 'age', 'gender', 'phone', 'email', 'planId', 'paymentMethod']);
        $membershipPlans = [
            'men-monthly' => ['Men\'s Membership - 1 Month', 2500],
            'men-quarterly' => ['Men\'s Membership - 3 Months', 4500],
            'men-six-month' => ['Men\'s Membership - 6 Months', 7500],
            'men-yearly' => ['Men\'s Membership - 1 Year', 14000],
            'women-monthly' => ['Women\'s Membership - 1 Month', 2200],
            'women-quarterly' => ['Women\'s Membership - 3 Months', 4200],
            'women-six-month' => ['Women\'s Membership - 6 Months', 7000],
            'women-yearly' => ['Women\'s Membership - 1 Year', 12000],
            'training-monthly' => ['Personal Training - 1 Month', 5000],
            'training-three-months' => ['Personal Training - 3 Months', 12000],
            'training-six-months' => ['Personal Training - 6 Months', 30000],
            'training-yearly' => ['Personal Training - 12 Months', 55000],
        ];
        $planId = cleanString($body['planId'], 40);
        if (!isset($membershipPlans[$planId])) jsonResponse(['success' => false, 'message' => 'Please choose a valid membership plan.'], 422);

        $name = cleanString($body['name'], 120);
        $age = filter_var($body['age'], FILTER_VALIDATE_INT);
        $gender = cleanString($body['gender'], 20);
        $phone = cleanString($body['phone'], 30);
        $email = strtolower(cleanString($body['email'], 190));
        $paymentMethod = cleanString($body['paymentMethod'], 30);
        if ($age === false || $age < 10 || $age > 100) jsonResponse(['success' => false, 'message' => 'Enter a valid age between 10 and 100.'], 422);
        if (!in_array($gender, ['Male', 'Female', 'Other', 'Prefer not to say'], true)) jsonResponse(['success' => false, 'message' => 'Choose a valid gender option.'], 422);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) jsonResponse(['success' => false, 'message' => 'Enter a valid email address.'], 422);
        if (strlen(preg_replace('/\D/', '', $phone)) < 7) jsonResponse(['success' => false, 'message' => 'Enter a valid phone number.'], 422);
        if (!in_array($paymentMethod, ['Card', 'QR', 'Cash'], true)) jsonResponse(['success' => false, 'message' => 'Choose card, QR, or cash.'], 422);

        $planName = $membershipPlans[$planId][0];
        $baseAmount = $membershipPlans[$planId][1];
        $serviceFee = $paymentMethod === 'Cash' ? 20 : 0;
        $amount = $baseAmount + $serviceFee;
        $paymentMethodLabel = $paymentMethod === 'Cash' ? 'Cash' : $paymentMethod . ' (Demo)';
        $paymentStatus = $paymentMethod === 'Cash' ? 'Pending Verification' : 'Demo - Not Charged';
        $db->beginTransaction();
        try {
            $statement = $db->prepare('INSERT INTO membership_applications (user_id, name, age, gender, phone, email, plan, address, emergencyName, emergencyPhone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
            $statement->execute([
                $_SESSION['user_id'] ?? null,
                $name,
                $age,
                $gender,
                $phone,
                $email,
                $planName,
                cleanString($body['address'] ?? '', 1000) ?: null,
                cleanString($body['emergencyName'] ?? '', 120) ?: null,
                cleanString($body['emergencyPhone'] ?? '', 30) ?: null,
            ]);
            $applicationId = (int) $db->lastInsertId();
            $statement = $db->prepare('INSERT INTO payments (application_id, member, plan, amount, service_fee, status, date, payment_method, reference) VALUES (?, ?, ?, ?, ?, ?, CURDATE(), ?, NULL)');
            $statement->execute([$applicationId, $name, $planName, $amount, $serviceFee, $paymentStatus, $paymentMethodLabel]);
            $paymentId = (int) $db->lastInsertId();
            $db->commit();
        } catch (Throwable $exception) {
            if ($db->inTransaction()) $db->rollBack();
            throw $exception;
        }

        jsonResponse([
            'success' => true,
            'message' => 'Demo checkout saved. No real card or QR payment was charged.',
            'paymentId' => $paymentId,
            'member' => $name,
            'plan' => $planName,
            'paymentMethod' => $paymentMethodLabel,
            'paymentStatus' => $paymentStatus,
            'baseAmount' => $baseAmount,
            'serviceFee' => $serviceFee,
            'totalAmount' => $amount,
            'paymentDate' => date('d M Y'),
        ], 201);
    }

    if ($method === 'POST' && $action === 'join') {
        validateRequired($body, ['name', 'age', 'gender', 'phone', 'plan']);
        $statement = $db->prepare('INSERT INTO membership_applications (user_id, name, age, gender, phone, email, plan, address, emergencyName, emergencyPhone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $statement->execute([
            $_SESSION['user_id'] ?? null, cleanString($body['name'], 120), max(10, min(100, (int) $body['age'])), cleanString($body['gender'], 20), cleanString($body['phone'], 30), cleanString($body['email'] ?? '', 190) ?: null, cleanString($body['plan'], 60), cleanString($body['address'] ?? '', 1000) ?: null, cleanString($body['emergencyName'] ?? '', 120) ?: null, cleanString($body['emergencyPhone'] ?? '', 30) ?: null,
        ]);
        jsonResponse(['success' => true, 'message' => 'Membership application submitted successfully.']);
    }

    if ($method === 'POST' && $action === 'submit_feedback') {
        validateRequired($body, ['name', 'email', 'rating', 'message']);
        $name = cleanString($body['name'], 120);
        $email = strtolower(cleanString($body['email'], 190));
        $phone = cleanString($body['phone'] ?? '', 30);
        $rating = filter_var($body['rating'], FILTER_VALIDATE_INT);
        $message = cleanString($body['message'], 2000);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) jsonResponse(['success' => false, 'message' => 'Enter a valid email address.'], 422);
        if ($rating === false || $rating < 1 || $rating > 5) jsonResponse(['success' => false, 'message' => 'Choose a rating from 1 to 5.'], 422);
        if (strlen($message) < 5) jsonResponse(['success' => false, 'message' => 'Feedback must be at least 5 characters.'], 422);

        $statement = $db->prepare('INSERT INTO enquiries (name, email, phone, message, rating) VALUES (?, ?, ?, ?, ?)');
        $statement->execute([$name, $email, $phone, $message, $rating]);
        jsonResponse(['success' => true, 'message' => 'Thank you! Your feedback has been sent to the FITNESS team.'], 201);
    }

    requireAdmin();
    if ($method === 'GET' && $action === 'admin_dashboard') {
        $counts = [];
        foreach (['users', 'trainers', 'plans', 'payments'] as $table) $counts[$table] = (int) $db->query("SELECT COUNT(*) FROM {$table}")->fetchColumn();
        $counts['active'] = (int) $db->query("SELECT COUNT(*) FROM membership_applications WHERE status = 'Approved'")->fetchColumn();
        $counts['expired'] = (int) $db->query("SELECT COUNT(*) FROM membership_applications WHERE status = 'Rejected'")->fetchColumn();
        $counts['newEnquiries'] = (int) $db->query('SELECT COUNT(*) FROM enquiries WHERE read_status = 0')->fetchColumn();
        $recent = $db->query('SELECT id, name, email, created_at FROM users ORDER BY created_at DESC LIMIT 4')->fetchAll();
        jsonResponse(['success' => true, 'stats' => $counts, 'recent' => $recent]);
    }

    if ($method === 'GET' && $action === 'payments') {
        $rows = $db->query('SELECT p.id, COALESCE(a.name, p.member) AS member, a.email, a.phone, a.age, a.gender, a.address, a.emergencyName AS emergency_name, a.emergencyPhone AS emergency_phone, p.plan, p.amount, p.service_fee, p.payment_method, p.reference, p.status, p.date, p.created_at FROM payments p LEFT JOIN membership_applications a ON a.id = p.application_id ORDER BY p.created_at DESC')->fetchAll();
        jsonResponse(['success' => true, 'data' => $rows]);
    }

    if ($method === 'GET' && $action === 'payment_reports') {
        $year = filter_var($_GET['year'] ?? date('Y'), FILTER_VALIDATE_INT);
        $month = filter_var($_GET['month'] ?? date('n'), FILTER_VALIDATE_INT);
        if ($year === false || $year < 2000 || $year > 2100 || $month === false || $month < 1 || $month > 12) {
            jsonResponse(['success' => false, 'message' => 'Choose a valid report year and month.'], 422);
        }

        $yearStart = sprintf('%04d-01-01', $year);
        $nextYearStart = sprintf('%04d-01-01', $year + 1);
        $monthStart = sprintf('%04d-%02d-01', $year, $month);
        $nextMonthStart = (new DateTimeImmutable($monthStart))->modify('+1 month')->format('Y-m-d');
        $summarySql = "SELECT COUNT(*) AS submitted_count, COALESCE(SUM(CASE WHEN status = 'Paid' THEN 1 ELSE 0 END), 0) AS paid_count, COALESCE(SUM(CASE WHEN status = 'Paid' THEN amount ELSE 0 END), 0) AS paid_amount, COALESCE(SUM(CASE WHEN status IN ('Pending Verification', 'Pending') THEN 1 ELSE 0 END), 0) AS pending_count FROM payments WHERE date >= ? AND date < ?";

        $statement = $db->prepare($summarySql);
        $statement->execute([$monthStart, $nextMonthStart]);
        $monthly = $statement->fetch();
        $statement->execute([$yearStart, $nextYearStart]);
        $yearly = $statement->fetch();

        $statement = $db->prepare("SELECT MONTH(date) AS month, COUNT(*) AS submitted_count, COALESCE(SUM(CASE WHEN status = 'Paid' THEN 1 ELSE 0 END), 0) AS paid_count, COALESCE(SUM(CASE WHEN status = 'Paid' THEN amount ELSE 0 END), 0) AS paid_amount, COALESCE(SUM(CASE WHEN status IN ('Pending Verification', 'Pending') THEN 1 ELSE 0 END), 0) AS pending_count FROM payments WHERE date >= ? AND date < ? GROUP BY MONTH(date) ORDER BY month");
        $statement->execute([$yearStart, $nextYearStart]);
        jsonResponse(['success' => true, 'year' => $year, 'month' => $month, 'monthly' => $monthly, 'yearly' => $yearly, 'months' => $statement->fetchAll()]);
    }

    if ($method === 'POST' && $action === 'payment_status') {
        validateRequired($body, ['id', 'status']);
        $paymentId = filter_var($body['id'], FILTER_VALIDATE_INT);
        $status = cleanString($body['status'], 30);
        if ($paymentId === false || $paymentId < 1 || !in_array($status, ['Paid', 'Rejected'], true)) {
            jsonResponse(['success' => false, 'message' => 'Choose a valid payment and status.'], 422);
        }

        $db->beginTransaction();
        try {
            $statement = $db->prepare('SELECT application_id, status FROM payments WHERE id = ? FOR UPDATE');
            $statement->execute([$paymentId]);
            $payment = $statement->fetch();
            if (!$payment) {
                $db->rollBack();
                jsonResponse(['success' => false, 'message' => 'Payment record not found.'], 404);
            }
            if ($payment['status'] !== 'Pending Verification') {
                $db->rollBack();
                jsonResponse(['success' => false, 'message' => 'Only pending payments can be verified.'], 409);
            }

            if ($status === 'Paid') {
                $statement = $db->prepare('UPDATE payments SET status = ?, date = CURDATE() WHERE id = ?');
            } else {
                $statement = $db->prepare('UPDATE payments SET status = ? WHERE id = ?');
            }
            $statement->execute([$status, $paymentId]);
            if ($payment['application_id']) {
                $applicationStatus = $status === 'Paid' ? 'Approved' : 'Rejected';
                $statement = $db->prepare('UPDATE membership_applications SET status = ? WHERE id = ?');
                $statement->execute([$applicationStatus, $payment['application_id']]);
            }
            $db->commit();
        } catch (Throwable $exception) {
            if ($db->inTransaction()) $db->rollBack();
            throw $exception;
        }

        jsonResponse(['success' => true, 'message' => 'Payment status updated.']);
    }

    $entities = ['members' => 'users', 'plans' => 'plans', 'trainers' => 'trainers', 'services' => 'services', 'facilities' => 'facilities', 'payments' => 'payments'];
    $fields = ['members' => ['name', 'email', 'phone', 'plan', 'status', 'joined'], 'plans' => ['name', 'price', 'duration', 'description'], 'trainers' => ['name', 'photo', 'specialization', 'experience', 'contact'], 'services' => ['name', 'description', 'status'], 'facilities' => ['name', 'image', 'description'], 'payments' => ['member', 'plan', 'amount', 'status', 'date']];
    if ($method === 'GET' && $action === 'enquiries') {
        $rows = $db->query('SELECT id, name, email, phone, message, rating, read_status AS `read`, created_at FROM enquiries ORDER BY created_at DESC')->fetchAll();
        foreach ($rows as &$row) $row['read'] = (bool) $row['read'];
        jsonResponse(['success' => true, 'data' => $rows]);
    }
    if ($method === 'GET' && isset($entities[$action])) jsonResponse(['success' => true, 'data' => fetchRows($db, $entities[$action])]);

    if ($method === 'POST' && $action === 'save') {
        $entity = cleanString($body['entity'] ?? '');
        if (!isset($entities[$entity])) jsonResponse(['success' => false, 'message' => 'Invalid entity.'], 422);
        $data = is_array($body['data'] ?? null) ? $body['data'] : [];
        validateRequired($data, $fields[$entity]);
        $columns = $fields[$entity];
        $values = array_map(fn(string $field): string => cleanString($data[$field] ?? '', 2000), $columns);
        if (!empty($body['id'])) {
            $set = implode(', ', array_map(fn(string $field): string => "`{$field}` = ?", $columns));
            $statement = $db->prepare("UPDATE {$entities[$entity]} SET {$set} WHERE id = ?");
            $statement->execute([...$values, (int) $body['id']]);
        } else {
            $statement = $db->prepare("INSERT INTO {$entities[$entity]} (`" . implode('`, `', $columns) . "`) VALUES (" . implode(', ', array_fill(0, count($columns), '?')) . ")");
            $statement->execute($values);
        }
        jsonResponse(['success' => true, 'message' => 'Record saved successfully.']);
    }
    if ($method === 'DELETE' && $action === 'delete') {
        $entity = cleanString($_GET['entity'] ?? '');
        if (!isset($entities[$entity])) jsonResponse(['success' => false, 'message' => 'Invalid delete request.'], 422);
        $statement = $db->prepare("DELETE FROM {$entities[$entity]} WHERE id = ?");
        $statement->execute([(int) ($_GET['id'] ?? 0)]);
        jsonResponse(['success' => true, 'message' => 'Record deleted successfully.']);
    }
    if ($method === 'POST' && $action === 'toggle_enquiry') {
        $statement = $db->prepare('UPDATE enquiries SET read_status = 1 - read_status WHERE id = ?');
        $statement->execute([(int) ($body['id'] ?? 0)]);
        jsonResponse(['success' => true]);
    }
    jsonResponse(['success' => false, 'message' => 'Unknown API action.'], 404);
} catch (Throwable $exception) {
    error_log($exception->getMessage());
    jsonResponse(['success' => false, 'message' => 'Server error. Check the PHP error log.'], 500);
}

# FITNESS PHP + MySQL backend

1. Install XAMPP and start **Apache** and **MySQL**.
2. Copy the `Fitness` folder to `C:/xampp/htdocs/Fitness`.
3. Open `http://localhost/phpmyadmin` once, then visit `http://localhost/Fitness/backend/install.php` to create the database and tables.
4. Open `http://localhost/Fitness/Frontend/index.html`.
5. Default admin: `admin@fitness.com` / `admin123`. Change it before deployment.
6. After updating the project, visit `http://localhost/Fitness/backend/install.php` again to add any new schema fields. The installer preserves existing records.

Membership checkout stores member and plan details. Card and QR options are clearly marked simulations: any 16-digit card number and 3-digit CVC can be entered in the browser demo, card fields are never sent to or stored by the backend, and these records are marked **Demo - Not Charged**. The displayed QR is a non-scannable preview; provide the gym's real UPI ID or QR image before enabling real QR payments. Cash records include a server-calculated ₹20 handling fee and remain **Pending Verification** until an admin confirms collection. Monthly and yearly reports count only payments an admin verifies as Paid; demo records are excluded.

The Community page accepts feedback with a 1–5 rating. Feedback is stored in the `enquiries` table and appears in Admin → Feedback / Enquiries, where it can be marked read. Revisit `http://localhost/Fitness/backend/install.php` after updating to add the feedback rating column to an existing database.

The backend uses PHP PDO with the XAMPP MySQL defaults: host `127.0.0.1`, user `root`, empty password, database `fitness_gym`. Override them with `DB_HOST`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` environment variables when needed.

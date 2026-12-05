document.addEventListener('DOMContentLoaded', function () {
    var apiUrl = window.location.port === '5500'
        ? window.location.protocol + '//' + window.location.hostname + '/Fitness/backend/api.php'
        : '../backend/api.php';
    var dialog = document.getElementById('membership-checkout');
    var detailsForm = document.getElementById('member-details-form');
    var paymentForm = document.getElementById('member-payment-form');
    var paymentMethod = document.getElementById('payment-method');
    var cardFields = document.getElementById('card-payment-fields');
    var cardInputs = [
        document.getElementById('demo-card-name'),
        document.getElementById('demo-card-number'),
        document.getElementById('demo-card-expiry'),
        document.getElementById('demo-card-cvc')
    ];
    var cashPaymentNote = document.getElementById('cash-payment-note');
    var cashFeeRow = document.getElementById('cash-fee-row');
    var qrPaymentPanel = document.getElementById('qr-payment-panel');
    var processingPanel = document.getElementById('payment-processing');
    var selectedPlanId = '';
    var selectedPlanAmount = 0;
    var memberDetails = null;

    function formatCurrency(amount) {
        return '₹' + Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
    }

    function updateAmountPreview() {
        var fee = paymentMethod.value === 'Cash' ? 20 : 0;
        document.getElementById('checkout-plan-amount').textContent = formatCurrency(selectedPlanAmount);
        document.getElementById('checkout-total-amount').textContent = formatCurrency(selectedPlanAmount + fee);
        cashFeeRow.hidden = fee === 0;
    }

    function updatePaymentFields() {
        var isCard = paymentMethod.value === 'Card';
        cardFields.hidden = !isCard;
        cardInputs.forEach(function (input) {
            input.disabled = !isCard;
            input.required = isCard;
        });
        qrPaymentPanel.hidden = paymentMethod.value !== 'QR';
        cashPaymentNote.hidden = paymentMethod.value !== 'Cash';
        updateAmountPreview();
    }

    function renderDemoQr() {
        var size = 21;
        var matrix = [];
        var seed = selectedPlanId.split('').reduce(function (sum, character) {
            return (sum * 31 + character.charCodeAt(0)) >>> 0;
        }, selectedPlanAmount);
        var finders = [[0, 0], [size - 7, 0], [0, size - 7]];

        for (var y = 0; y < size; y += 1) {
            matrix[y] = [];
            for (var x = 0; x < size; x += 1) matrix[y][x] = false;
        }

        finders.forEach(function (origin) {
            var originX = origin[0];
            var originY = origin[1];
            for (var offsetY = 0; offsetY < 7; offsetY += 1) {
                for (var offsetX = 0; offsetX < 7; offsetX += 1) {
                    matrix[originY + offsetY][originX + offsetX] =
                        offsetX === 0 || offsetX === 6 || offsetY === 0 || offsetY === 6 ||
                        (offsetX >= 2 && offsetX <= 4 && offsetY >= 2 && offsetY <= 4);
                }
            }
        });

        for (var row = 0; row < size; row += 1) {
            for (var column = 0; column < size; column += 1) {
                var reserved = finders.some(function (origin) {
                    return column >= origin[0] - 1 && column <= origin[0] + 7 &&
                        row >= origin[1] - 1 && row <= origin[1] + 7;
                });
                if (!reserved) {
                    var value = (seed + column * 17 + row * 31 + column * row * 7) >>> 0;
                    matrix[row][column] = value % 5 < 2;
                }
            }
        }

        document.getElementById('demo-qr-code').innerHTML = matrix.map(function (row) {
            return row.map(function (isDark) {
                return '<span class="' + (isDark ? 'is-dark' : '') + '"></span>';
            }).join('');
        }).join('');
    }

    function validateDemoCard() {
        var cardNumber = document.getElementById('demo-card-number').value.replace(/\D/g, '');
        var expiry = document.getElementById('demo-card-expiry').value.split('-');
        var cvc = document.getElementById('demo-card-cvc').value.replace(/\D/g, '');
        if (cardNumber.length !== 16) return 'Enter a 16-digit card number.';
        if (cvc.length !== 3) return 'Enter a 3-digit CVC.';
        if (expiry.length !== 2) return 'Enter a valid future expiry date.';

        var expiryYear = Number(expiry[0]);
        var expiryMonth = Number(expiry[1]);
        var today = new Date();
        if (expiryYear < today.getFullYear() || (expiryYear === today.getFullYear() && expiryMonth < today.getMonth() + 1)) {
            return 'Enter a valid future expiry date.';
        }
        return '';
    }

    document.getElementById('demo-card-number').addEventListener('input', function (event) {
        var input = event.currentTarget;
        var digitsBeforeCaret = input.value.slice(0, input.selectionStart).replace(/\D/g, '').length;
        var digits = input.value.replace(/\D/g, '').slice(0, 16);
        input.value = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
        var caretPosition = Math.min(digitsBeforeCaret + Math.floor(digitsBeforeCaret / 4), input.value.length);
        input.setSelectionRange(caretPosition, caretPosition);
    });

    document.getElementById('demo-card-cvc').addEventListener('input', function (event) {
        event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 3);
    });

    function closeDialog() {
        if (!processingPanel.hidden) return;
        dialog.close();
    }

    function parseResponse(response) {
        return response.text().then(function (text) {
            var data;
            try {
                data = JSON.parse(text);
            } catch (error) {
                throw new Error('PHP API unavailable. Open the website through http://localhost/Fitness.');
            }
            if (!response.ok || !data.success) throw new Error(data.message || 'Could not submit the membership request.');
            return data;
        });
    }

    function runDemoPayment(payload, button) {
        var methodLabel = payload.paymentMethod === 'Card' ? 'Card (Demo)' :
            payload.paymentMethod === 'QR' ? 'QR (Demo)' : 'Cash';
        var total = selectedPlanAmount + (payload.paymentMethod === 'Cash' ? 20 : 0);
        var progress = document.getElementById('processing-progress');
        var message = document.getElementById('processing-message');
        var error = document.getElementById('payment-error');

        document.getElementById('processing-method').textContent = methodLabel;
        document.getElementById('processing-amount').textContent = formatCurrency(total);
        progress.style.width = '28%';
        message.textContent = 'Initializing the safe demo...';
        paymentForm.hidden = true;
        processingPanel.hidden = false;
        button.disabled = true;
        button.textContent = 'Processing...';
        error.textContent = '';

        window.setTimeout(function () {
            progress.style.width = '68%';
            message.textContent = 'Simulating payment authorization...';
        }, 400);

        window.setTimeout(function () {
            progress.style.width = '100%';
            message.textContent = 'Saving the demo receipt...';
            fetch(apiUrl + '?action=membership_checkout', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }).then(parseResponse).then(function (data) {
                processingPanel.hidden = true;
                var receipt = {
                    paymentId: data.paymentId,
                    member: data.member || memberDetails.name,
                    address: memberDetails.address || '',
                    email: memberDetails.email || '',
                    phone: memberDetails.phone || '',
                    plan: data.plan,
                    paymentMethod: data.paymentMethod,
                    paymentStatus: data.paymentStatus,
                    baseAmount: Number(data.baseAmount),
                    serviceFee: Number(data.serviceFee),
                    totalAmount: Number(data.totalAmount),
                    paymentDate: data.paymentDate || ''
                };
                try {
                    sessionStorage.setItem('fitnessPaymentReceipt', JSON.stringify(receipt));
                } catch (storageError) {
                    paymentForm.hidden = false;
                    error.textContent = 'Checkout was saved as receipt #' + data.paymentId + ', but browser storage is blocked. Contact the gym administrator with this receipt ID.';
                    return;
                }
                closeDialog();
                window.location.assign('payment-receipt.html');
            }).catch(function (requestError) {
                processingPanel.hidden = true;
                paymentForm.hidden = false;
                error.textContent = requestError.message;
                document.getElementById('payment-method').focus();
            }).finally(function () {
                button.disabled = false;
                button.textContent = 'Process Payment';
            });
        }, 1100);
    }

    function updateSelectedPlan(button) {
        var card = button.closest('.pricing-card, .training-card');
        var planTitle = card.querySelector('h3').textContent.trim();
        var planCategory = card.querySelector('.pricing-plan, .training-plan').textContent.trim();
        var price = card.querySelector('.pricing-price, .training-price').textContent.trim();
        var summary = planCategory + ' · ' + planTitle + ' · ' + price;
        selectedPlanId = button.dataset.planId;
        selectedPlanAmount = Number(price.replace(/[^\d]/g, ''));

        document.getElementById('details-plan-summary').textContent = summary;
        document.getElementById('payment-plan-summary').textContent = summary;
        document.getElementById('details-error').textContent = '';
        document.getElementById('payment-error').textContent = '';
        processingPanel.hidden = true;
        detailsForm.reset();
        paymentForm.reset();
        renderDemoQr();
        updatePaymentFields();
        detailsForm.hidden = false;
        paymentForm.hidden = true;
        dialog.showModal();
    }

    document.querySelectorAll('.choose-plan-button').forEach(function (button) {
        button.addEventListener('click', function () {
            updateSelectedPlan(button);
        });
    });

    document.querySelectorAll('[data-close-checkout]').forEach(function (button) {
        button.addEventListener('click', closeDialog);
    });

    dialog.addEventListener('cancel', function (event) {
        if (!processingPanel.hidden) event.preventDefault();
    });
    dialog.addEventListener('click', function (event) {
        if (event.target === dialog) closeDialog();
    });

    paymentMethod.addEventListener('change', updatePaymentFields);

    detailsForm.addEventListener('submit', function (event) {
        event.preventDefault();
        memberDetails = Object.fromEntries(new FormData(detailsForm));
        detailsForm.hidden = true;
        paymentForm.hidden = false;
        document.getElementById('payment-error').textContent = '';
    });

    document.getElementById('back-to-member-details').addEventListener('click', function () {
        paymentForm.hidden = true;
        detailsForm.hidden = false;
    });

    paymentForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var method = paymentMethod.value;
        if (method === 'Card') {
            var cardError = validateDemoCard();
            if (cardError) {
                document.getElementById('payment-error').textContent = cardError;
                return;
            }
            cardInputs.forEach(function (input) { input.value = ''; });
        }

        runDemoPayment(Object.assign({}, memberDetails, {
            planId: selectedPlanId,
            paymentMethod: method
        }), document.getElementById('process-payment-button'));
    });

});

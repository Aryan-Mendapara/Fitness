document.addEventListener('DOMContentLoaded', function () {
    var status = document.getElementById('receipt-page-status');
    var receipt = document.getElementById('payment-receipt');
    var receiptData;

    function formatCurrency(amount) {
        return 'INR ' + Number(amount || 0).toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function loadReceipt() {
        var storedReceipt = sessionStorage.getItem('fitnessPaymentReceipt');
        if (!storedReceipt) throw new Error('Receipt details are unavailable. Please complete a membership checkout first.');

        var data;
        try {
            data = JSON.parse(storedReceipt);
        } catch (error) {
            throw new Error('The saved receipt details could not be read. Please contact the gym administrator.');
        }
        if (!data || !/^\d+$/.test(String(data.paymentId)) || !data.member || !data.plan ||
            !data.paymentMethod || !data.paymentStatus ||
            !Number.isFinite(Number(data.baseAmount)) ||
            !Number.isFinite(Number(data.serviceFee)) ||
            !Number.isFinite(Number(data.totalAmount))) {
            throw new Error('The saved receipt details are incomplete. Please contact the gym administrator.');
        }
        return data;
    }

    function renderReceipt(data) {
        var fee = Number(data.serviceFee);
        var isDemoCardOrQr = String(data.paymentMethod).indexOf('(Demo)') !== -1;
        var statusText = String(data.paymentStatus).toLowerCase();
        var statusElement = document.getElementById('receipt-status');
        document.getElementById('receipt-id').textContent = '#' + data.paymentId;
        document.getElementById('receipt-member').textContent = data.member;
        document.getElementById('receipt-plan').textContent = data.plan;
        document.getElementById('receipt-method').textContent = data.paymentMethod;
        document.getElementById('receipt-base-amount').textContent = formatCurrency(data.baseAmount);
        document.getElementById('receipt-unit-price').textContent = formatCurrency(data.baseAmount);
        document.getElementById('receipt-subtotal').textContent = formatCurrency(data.baseAmount);
        document.getElementById('receipt-fee').textContent = formatCurrency(fee);
        document.getElementById('receipt-total').textContent = formatCurrency(data.totalAmount);
        document.getElementById('receipt-date').textContent = data.paymentDate || '';
        document.getElementById('receipt-address').textContent = data.address || '';
        document.getElementById('receipt-address').hidden = !data.address;
        document.getElementById('receipt-email').textContent = data.email || '';
        document.getElementById('receipt-email').hidden = !data.email;
        document.getElementById('receipt-phone').textContent = data.phone || '';
        document.getElementById('receipt-phone').hidden = !data.phone;
        statusElement.textContent = data.paymentStatus;
        statusElement.classList.toggle('is-demo', statusText.indexOf('demo') !== -1);
        statusElement.classList.toggle('is-pending', statusText.indexOf('pending') !== -1);
        statusElement.classList.toggle('is-paid', statusText === 'paid');
        document.getElementById('receipt-fee-row').hidden = fee === 0;
        document.getElementById('receipt-message').textContent = isDemoCardOrQr
            ? 'The demo payment flow completed. No card or QR payment was made.'
            : 'Cash payment details were recorded. The gym must confirm collection before membership approval.';
        status.hidden = true;
        receipt.hidden = false;
        document.title = 'FITNESS | Receipt #' + data.paymentId;
    }

    function printReceipt() {
        window.print();
    }

    function downloadPdf(button) {
        var pdfStatus = document.getElementById('receipt-pdf-status');
        if (typeof window.html2pdf !== 'function') {
            pdfStatus.textContent = 'The PDF tool did not load. Check your internet connection and try again.';
            return;
        }

        var actions = receipt.querySelector('.receipt-actions');
        var note = receipt.querySelector('.receipt-pdf-note');
        var actionsWereHidden = actions.hidden;
        var noteWasHidden = note.hidden;
        receipt.classList.add('receipt-pdf-render');
        actions.hidden = true;
        note.hidden = true;
        button.disabled = true;
        button.textContent = 'Generating PDF...';
        pdfStatus.textContent = 'Generating PDF...';
        window.html2pdf().set({
            margin: 16,
            filename: 'FITNESS-invoice-' + receiptData.paymentId + '.pdf',
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollY: 0 },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
            pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
        }).from(receipt).save().then(function () {
            pdfStatus.textContent = 'PDF downloaded.';
        }).catch(function (error) {
            pdfStatus.textContent = 'Could not generate the PDF: ' + error.message;
        }).finally(function () {
            receipt.classList.remove('receipt-pdf-render');
            actions.hidden = actionsWereHidden;
            note.hidden = noteWasHidden;
            button.disabled = false;
            button.innerHTML = '<i class="bi bi-file-earmark-pdf"></i> Download PDF';
        });
    }

    document.getElementById('print-receipt').addEventListener('click', printReceipt);
    document.getElementById('download-receipt-pdf').addEventListener('click', function (event) {
        downloadPdf(event.currentTarget);
    });

    try {
        receiptData = loadReceipt();
        renderReceipt(receiptData);
    } catch (error) {
        status.textContent = error.message;
    }
});

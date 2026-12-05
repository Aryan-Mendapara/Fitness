document.addEventListener('DOMContentLoaded', function () {
    var apiUrl = window.location.port === '5500'
        ? window.location.protocol + '//' + window.location.hostname + '/Fitness/backend/api.php'
        : '../backend/api.php';
    var form = document.getElementById('community-feedback-form');
    var status = document.getElementById('feedback-form-status');
    var submitButton = document.getElementById('feedback-submit-button');

    form.addEventListener('submit', function (event) {
        event.preventDefault();
        status.textContent = '';
        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';

        fetch(apiUrl + '?action=submit_feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.fromEntries(new FormData(form)))
        }).then(function (response) {
            return response.text().then(function (text) {
                var data;
                try {
                    data = JSON.parse(text);
                } catch (error) {
                    throw new Error('Could not connect to the feedback service. Please try again later.');
                }
                if (!response.ok || !data.success) {
                    throw new Error(data.message || 'Your feedback could not be submitted.');
                }
                return data;
            });
        }).then(function (data) {
            form.reset();
            status.classList.remove('is-error');
            status.textContent = data.message;
        }).catch(function (error) {
            status.classList.add('is-error');
            status.textContent = error.message;
        }).finally(function () {
            submitButton.disabled = false;
            submitButton.textContent = 'Submit Feedback';
        });
    });
});

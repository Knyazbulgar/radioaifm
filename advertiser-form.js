document.addEventListener('DOMContentLoaded', function () {
  const form = document.getElementById('advertiser-form');
  if (!form) return;

  const button = form.querySelector('button[type="submit"]');
  const status = document.getElementById('form-message');
  const field = name => form.elements.namedItem(name);
  const read = name => field(name).value.trim();
  const endpoint = 'https://radioaifm-contact.pesnibulgara.workers.dev';

  function show(text, type) {
    status.className = 'form-message ' + type;
    status.textContent = text;
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (button.disabled || !form.reportValidity()) return;
    if (!read('name')) {
      show('Укажите ваше имя.', 'error');
      field('name').focus();
      return;
    }

    // The existing contact service forwards only name, email and message.
    const message = [
      '📣 ЗАЯВКА НА РЕКЛАМУ',
      'Компания: ' + (read('company') || 'не указана'),
      'Телефон: ' + (read('phone') || 'не указан'),
      'Бюджет: ' + field('budget').selectedOptions[0].textContent.trim(),
      '',
      read('message') || 'Без комментария'
    ].join('\n');
    const payload = { name: read('name'), email: read('email'), message };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    button.disabled = true;
    button.textContent = 'Отправка…';
    show('', '');

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || result?.ok !== true) throw new Error('Unconfirmed');
      form.reset();
      show('Заявка отправлена! Мы свяжемся с вами в течение 24 часов.', 'success');
    } catch {
      show('Доставку подтвердить не удалось. Данные остались в форме. Можно написать нам на почту ниже.', 'error');
    } finally {
      clearTimeout(timeout);
      button.disabled = false;
      button.textContent = 'Отправить заявку';
    }
  });
  button.disabled = false;
});

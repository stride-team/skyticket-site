(() => {
  const form = document.querySelector('form[data-review]');
  if (!form || !('onformdata' in form)) return;
  const { comment, score } = form.elements;
  const status = form.querySelector('output');
  const showScore = () => {
    const rating = Number(score.value);
    status.value = rating ? rating + ' из 5' : '';
    form.querySelectorAll('.ed-stars label').forEach((label, index) => {
      label.classList.toggle('filled', index < rating);
    });
  };
  const cleanText = () => comment.value.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069]/g, '').trim();
  const validate = () => comment.setCustomValidity(cleanText() ? '' : 'Напишите пару слов о поездке.');
  comment.addEventListener('input', validate);
  form.addEventListener('change', showScore);
  form.addEventListener('submit', (event) => {
    validate();
    if (!form.reportValidity()) event.preventDefault();
  });
  // Let the browser open the chat on explicit submission. No local review storage.
  form.addEventListener('formdata', (event) => {
    const data = event.formData;
    const text = [
      'Здравствуйте, SkyTicket! Хочу оставить отзыв.',
      'Моя оценка — ' + data.get('score') + ' из 5.',
      data.get('destination') && 'Направление — ' + data.get('destination') + '.',
      cleanText(),
    ]
      .filter(Boolean)
      .join('\n');
    for (const field of ['score', 'destination', 'comment']) data.delete(field);
    data.set('text', text);
  });
  form.hidden = false;
  document.querySelector('[data-review-direct]').hidden = true;
  showScore();
  window.addEventListener('pageshow', showScore);
})();

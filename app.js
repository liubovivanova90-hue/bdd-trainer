const state = {
  data: null,
  mode: 'ticket',
  session: null,
  lastConfig: null,
  timerId: null,
};

const el = (id) => document.getElementById(id);
const labels = ['а', 'б', 'в', 'г', 'д'];

const views = {
  setup: el('setupView'),
  quiz: el('quizView'),
  result: el('resultView'),
};

function showView(name) {
  Object.entries(views).forEach(([key, view]) => {
    view.hidden = key !== name;
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getStats() {
  try {
    return JSON.parse(localStorage.getItem('bdd-trainer-stats')) || { attempts: 0, best: 0, last: null };
  } catch {
    return { attempts: 0, best: 0, last: null };
  }
}

function saveStats(result) {
  const previous = getStats();
  const next = {
    attempts: previous.attempts + 1,
    best: Math.max(previous.best || 0, result.percent),
    last: result,
  };
  localStorage.setItem('bdd-trainer-stats', JSON.stringify(next));
  renderStats();
}

function renderStats() {
  const stats = getStats();
  if (!stats.last) {
    el('lastResult').textContent = 'Пока нет результата';
    el('statsSummary').textContent = 'Начните первую тренировку';
    return;
  }
  el('lastResult').textContent = `${stats.last.percent}% · ${stats.last.correct}/${stats.last.total}`;
  el('statsSummary').textContent = `Попыток ${stats.attempts} · лучший результат ${stats.best}%`;
}

function fillThemes() {
  const select = el('themeSelect');
  select.innerHTML = '';
  Object.entries(state.data.themes).forEach(([id, title]) => {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = `Тема ${id}. ${title}`;
    select.append(option);
  });
  select.disabled = false;
}

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.mode-card').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.mode === mode);
  });
  el('themeField').hidden = mode !== 'theme';
  el('questionLimitField').hidden = mode !== 'theme';
}

function buildQuestionSet() {
  const all = state.data.questions;
  let questions = all;
  if (state.mode === 'theme') {
    const themeId = Number(el('themeSelect').value);
    questions = all.filter((question) => question.theme === themeId);
    if (el('questionLimit').value === '20' && questions.length > 20) {
      questions = questions.slice(0, 20);
    }
  } else {
    questions = all.slice(0, 20);
  }
  if (el('shuffleToggle').checked) {
    questions = shuffle(questions);
  }
  return questions;
}

function startSession() {
  const questions = buildQuestionSet();
  if (!questions.length) return;
  state.lastConfig = {
    mode: state.mode,
    theme: el('themeSelect').value,
    limit: el('questionLimit').value,
    shuffle: el('shuffleToggle').checked,
  };
  state.session = {
    questions,
    index: 0,
    correct: 0,
    errors: 0,
    answered: false,
    timeLeft: 20 * 60,
    timedOut: false,
  };
  el('quizModeLabel').textContent = state.mode === 'ticket' ? 'Случайный билет' : 'Тренировка по теме';
  el('quizThemeLabel').textContent = state.mode === 'ticket'
    ? '20 вопросов'
    : `Тема ${state.session.questions[0].theme}`;
  startTimer();
  renderQuestion();
  showView('quiz');
}

function startTimer() {
  clearInterval(state.timerId);
  state.timerId = setInterval(() => {
    if (!state.session) return;
    state.session.timeLeft -= 1;
    renderTimer();
    if (state.session.timeLeft <= 0) {
      state.session.timedOut = true;
      finishSession();
    }
  }, 1000);
  renderTimer();
}

function renderTimer() {
  if (!state.session) return;
  const seconds = Math.max(0, state.session.timeLeft);
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const rest = String(seconds % 60).padStart(2, '0');
  el('timer').textContent = `${minutes}:${rest}`;
  el('timer').classList.toggle('is-warning', seconds <= 120);
}

function renderQuestion() {
  const session = state.session;
  const question = session.questions[session.index];
  const total = session.questions.length;
  el('progressText').textContent = `Вопрос ${session.index + 1} из ${total}`;
  el('scoreText').textContent = `Верно ${session.correct}`;
  el('progressBar').style.width = `${(session.index / total) * 100}%`;
  el('questionKicker').textContent = `Тема ${question.theme} · Вопрос ${question.number}`;
  el('questionText').textContent = question.question;
  el('answers').innerHTML = '';
  el('answerNote').hidden = true;
  el('nextButton').hidden = true;
  el('asideCorrect').textContent = session.correct;
  el('asideErrors').textContent = session.errors;

  question.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'answer-button';
    button.dataset.index = String(index);
    const label = document.createElement('span');
    label.className = 'answer-label';
    label.textContent = option.label || labels[index] || String(index + 1);
    const copy = document.createElement('span');
    copy.className = 'answer-copy';
    if (option.text) copy.append(document.createTextNode(option.text));
    if (option.image) {
      const image = document.createElement('img');
      image.src = option.image;
      image.alt = `Иллюстрация варианта ${option.label || labels[index]}`;
      copy.append(image);
    }
    if (!option.text && !option.image) copy.textContent = 'Вариант без текста в исходном PDF';
    button.append(label, copy);
    button.addEventListener('click', () => handleAnswer(index));
    el('answers').append(button);
  });
}

function handleAnswer(selected) {
  const session = state.session;
  if (!session || session.answered) return;
  const question = session.questions[session.index];
  session.answered = true;
  const isCorrect = selected === question.correct;
  if (isCorrect) session.correct += 1;
  else session.errors += 1;

  document.querySelectorAll('.answer-button').forEach((button, index) => {
    button.disabled = true;
    if (index === question.correct) button.classList.add('is-correct');
    if (index === selected && !isCorrect) button.classList.add('is-wrong');
  });
  const note = el('answerNote');
  note.hidden = false;
  note.className = `answer-note ${isCorrect ? 'success' : 'error'}`;
  note.textContent = isCorrect
    ? 'Ответ верный.'
    : `Ответ неверный. Правильный вариант — ${labels[question.correct] || question.options[question.correct]?.label}.`;
  el('scoreText').textContent = `Верно ${session.correct}`;
  el('asideCorrect').textContent = session.correct;
  el('asideErrors').textContent = session.errors;
  el('nextButton').hidden = false;
  el('nextButton').textContent = session.index === session.questions.length - 1 ? 'Показать результат →' : 'Следующий вопрос →';
}

function nextQuestion() {
  if (!state.session?.answered) return;
  if (state.session.index >= state.session.questions.length - 1) {
    finishSession();
    return;
  }
  state.session.index += 1;
  state.session.answered = false;
  renderQuestion();
}

function finishSession() {
  if (!state.session) return;
  clearInterval(state.timerId);
  const session = state.session;
  const total = session.questions.length;
  const percent = Math.round((session.correct / total) * 100);
  const passed = state.mode === 'ticket' ? session.errors <= 2 && !session.timedOut : percent >= 70;
  const result = { correct: session.correct, errors: total - session.correct, total, percent, passed };
  saveStats(result);
  el('resultIcon').textContent = passed ? '✓' : '!';
  el('resultIcon').classList.toggle('is-fail', !passed);
  el('resultTitle').textContent = passed ? 'Хороший результат' : 'Есть что повторить';
  el('resultSubtitle').textContent = session.timedOut
    ? 'Время закончилось. Повторите тренировку и попробуйте пройти её спокойнее.'
    : state.mode === 'ticket'
      ? (passed ? 'Для этого билета допущено не более двух ошибок.' : 'Для успешного результата в билете нужно допустить не более двух ошибок.')
      : 'Результат сохранён в этом браузере.';
  el('resultCorrect').textContent = session.correct;
  el('resultErrors').textContent = total - session.correct;
  el('resultPercent').textContent = `${percent}%`;
  showView('result');
}

function quitSession() {
  clearInterval(state.timerId);
  state.session = null;
  showView('setup');
}

async function loadData() {
  try {
    const response = await fetch('questions.json');
    if (!response.ok) throw new Error('Не удалось загрузить вопросы');
    state.data = await response.json();
    fillThemes();
    el('questionCountPill').textContent = `${state.data.questions.length} вопросов`;
    el('loadStatus').textContent = 'Вопросы загружены';
    el('startButton').disabled = false;
    renderStats();
  } catch (error) {
    el('loadStatus').textContent = 'Ошибка загрузки';
    el('startButton').textContent = 'Откройте сайт через GitHub Pages или локальный сервер';
    console.error(error);
  }
}

document.querySelectorAll('.mode-card').forEach((button) => {
  button.addEventListener('click', () => setMode(button.dataset.mode));
});
el('startButton').addEventListener('click', startSession);
el('nextButton').addEventListener('click', nextQuestion);
el('quitButton').addEventListener('click', quitSession);
el('homeButton').addEventListener('click', () => showView('setup'));
el('retryButton').addEventListener('click', () => {
  if (state.lastConfig) {
    setMode(state.lastConfig.mode);
    el('themeSelect').value = state.lastConfig.theme;
    el('questionLimit').value = state.lastConfig.limit;
    el('shuffleToggle').checked = state.lastConfig.shuffle;
  }
  startSession();
});
el('brandLink').addEventListener('click', (event) => {
  event.preventDefault();
  quitSession();
});
el('clearStats').addEventListener('click', () => {
  localStorage.removeItem('bdd-trainer-stats');
  renderStats();
});
el('themeToggle').addEventListener('click', () => {
  document.body.classList.toggle('dark');
  localStorage.setItem('bdd-trainer-dark', document.body.classList.contains('dark') ? '1' : '0');
});
if (localStorage.getItem('bdd-trainer-dark') === '1') document.body.classList.add('dark');
setMode('ticket');
loadData();

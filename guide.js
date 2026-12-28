(() => {
  const dialog = $('tutorial'), video = $('walkthrough'), notice = $('videoNotice');
  const chapters = document.querySelectorAll('#chapters [data-at]');
  function highlight() {
    const current = Math.min(60, Math.floor(video.currentTime / 10) * 10);
    chapters.forEach(b => b.setAttribute('aria-current', +b.dataset.at === current ? 'step' : 'false'));
  }
  function message(text) {
    notice.textContent = text;
    notice.hidden = !text;
  }
  function jump(time) {
    if (video.error) video.load();
    video.currentTime = time;
    highlight();
    video.play().catch(e => {
      if (dialog.open && !video.error && e.name !== 'AbortError') message('영상의 재생 버튼을 누르세요. 재생이 어려우면 글로 보기를 선택하세요.');
    });
  }
  $('guide').onclick = () => {
    if (busy || rec?.state === 'recording') return say('현재 작업이 끝나면 사용법을 열어 주세요.');
    if (playing) stop();
    dialog.showModal();
    dialog.scrollTop = 0;
    jump(0);
  };
  video.ontimeupdate = highlight;
  video.onplaying = () => message('');
  video.onerror = () => message('영상을 열지 못했습니다. 인터넷 연결을 확인하거나 글로 보기를 선택하세요.');
  chapters.forEach(b => b.onclick = () => jump(+b.dataset.at));
  $('replayGuide').onclick = () => jump(0);
  dialog.onclose = () => video.pause();
  $('readGuide').onclick = () => {
    dialog.close();
    $('info').showModal();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); });

  const install = $('installSheet'), now = $('installNow');
  let request;
  function installed() {
    $('installHelp').hidden = $('installFromGuide').hidden = true;
    if (install.open) install.close();
  }
  if (navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches) installed();
  $('installFromGuide').onclick = $('installHelp').onclick = () => {
    video.pause();
    install.showModal();
  };
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    request = e;
    now.hidden = false;
  });
  now.onclick = async () => {
    if (!request) return;
    const prompt = request;
    request = null;
    now.hidden = true;
    try { await prompt.prompt(); } catch { /* Manual steps remain visible. */ }
  };
  window.addEventListener('appinstalled', installed);
})();

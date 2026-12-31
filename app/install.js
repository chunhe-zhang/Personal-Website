const installButton = document.getElementById('install');
const guide = document.getElementById('guide');
const statusText = document.getElementById('status');
let installPrompt;

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
  guide.hidden = true;
});

installButton.addEventListener('click', async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = null;
  installButton.hidden = true;
  guide.hidden = false;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === 'accepted') guide.hidden = true;
  } catch {
    guide.open = true;
  }
});

window.addEventListener('appinstalled', () => {
  installButton.hidden = true;
  guide.hidden = true;
  statusText.textContent = 'CZ Live Coding is installed. Open it from your apps.';
});

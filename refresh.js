(() => {
  const button = document.createElement('button');
  button.id = 'x-home-refresh-extension';
  button.type = 'button';
  button.textContent = '↻ 刷新帖子';
  button.setAttribute('aria-label', '刷新首页时间线');

  const newPostsLabel = /^(?:显示\s*[\d,.+]+\s*(?:条\s*)?(?:新)?(?:帖子|帖文)|show\s+[\d,.+]+\s+(?:new\s+)?posts?)$/i;
  let preparedButton;
  let preparedColumn;
  let preparedTab;

  function isNewPostsButton(control, column) {
    return control?.isConnected && column?.contains(control) &&
      !control.closest('article, [role="dialog"], [aria-hidden="true"]') &&
      !control.disabled && control.getAttribute('aria-disabled') !== 'true' &&
      newPostsLabel.test(control.textContent.trim());
  }

  function prepareAction() {
    preparedColumn = document.querySelector('[data-testid="primaryColumn"]');
    preparedTab = preparedColumn?.querySelector('[role="tab"][aria-selected="true"]');
    // X virtualizes timeline cells. Its new-posts control need not be in the first cell.
    preparedButton = Array.from(preparedColumn?.querySelectorAll('button, [role="button"]') ?? [])
      .find(control => isNewPostsButton(control, preparedColumn));
  }

  button.addEventListener('pointerenter', prepareAction);
  button.addEventListener('focus', prepareAction);
  button.addEventListener('click', () => {
    if (!/^\/home\/?$/.test(location.pathname)) return;
    const column = document.querySelector('[data-testid="primaryColumn"]');
    const tab = column?.querySelector('[role="tab"][aria-selected="true"]');
    if (column !== preparedColumn || tab !== preparedTab || !isNewPostsButton(preparedButton, column)) {
      prepareAction();
    }
    const action = preparedButton ??
      document.querySelector('a[data-testid="AppTabBar_Home_Link"][href="/home"]');
    preparedButton = undefined;
    if (!action) return;
    // Prevent a rapid double click without delaying the first request.
    button.disabled = true;
    try {
      action.click();
    } finally {
      window.setTimeout(() => { button.disabled = false; }, 300);
    }
  });

  // The settings can hide this button (refreshButton: false); it is shown by default.
  let enabled = true;
  function updateButton() {
    preparedButton = undefined;
    if (enabled && /^\/home\/?$/.test(location.pathname)) {
      if (!button.isConnected) document.body.append(button);
    } else {
      button.remove();
    }
  }

  chrome.storage.local.get('refreshButton').catch(() => ({})).then(stored => {
    enabled = stored.refreshButton !== false;
    updateButton();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.refreshButton) return;
    enabled = changes.refreshButton.newValue !== false;
    updateButton();
  });
  window.navigation.addEventListener('currententrychange', updateButton);
})();

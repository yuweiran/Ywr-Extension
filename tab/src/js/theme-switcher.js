/** 主题切换器 */
const ThemeSwitcher = (function () {
  const STORAGE_KEY = 'ywr-extension-theme';
  const DEFAULT_THEME = 'orbit';
  // 顶栏是主题清单的唯一来源，设置面板沿用相同的名称和顺序。
  const themes = new Map();

  let currentTheme = DEFAULT_THEME;
  let themeSwitcherEl = null;
  let themeBtn = null;

  /**
   * 初始化主题切换器
   */
  const init = () => {
    themeSwitcherEl = document.getElementById('theme-switcher');
    themeBtn = document.querySelector('.ipage-aside-theme');
    themeSwitcherEl.querySelectorAll('.theme-option').forEach((option) => {
      themes.set(option.dataset.theme, option);
    });

    // 从存储中读取已保存的主题
    loadSavedTheme();

    // 绑定事件
    bindEvents();
  };

  /**
   * 从 localStorage 加载已保存的主题
   */
  const loadSavedTheme = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (themes.has(saved)) {
        currentTheme = saved;
      }
      // 无论是否有保存的主题，都应用当前主题
      applyTheme(currentTheme);
    } catch (e) {
      console.warn('Failed to load theme from storage:', e);
      applyTheme(currentTheme);
    }
  };

  /**
   * 应用主题
   */
  const applyTheme = (theme) => {
    if (!themes.has(theme)) {
      theme = DEFAULT_THEME;
    }
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('scene-theme', themes.get(theme).hasAttribute('data-scene'));
    currentTheme = theme;

    // 保存到 localStorage
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (e) {
      console.warn('Failed to save theme to storage:', e);
    }

    updateActiveState();
    document.dispatchEvent(new Event('themechange'));
  };

  /**
   * 更新选中状态的样式
   */
  const updateActiveState = () => {
    themes.forEach((option, id) => {
      option.classList.toggle('is-active', id === currentTheme);
    });
  };

  /**
   * 切换下拉菜单显示/隐藏
   */
  const toggleDropdown = () => {
    if (!themeSwitcherEl) return;
    themeSwitcherEl.classList.toggle('is-visible');
  };

  /**
   * 隐藏下拉菜单
   */
  const hideDropdown = () => {
    if (!themeSwitcherEl) return;
    themeSwitcherEl.classList.remove('is-visible');
  };

  /**
   * 绑定事件
   */
  const bindEvents = () => {
    // 点击主题图标切换下拉菜单
    if (themeBtn) {
      themeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDropdown();
      });
    }

    // 点击主题选项切换主题
    if (themeSwitcherEl) {
      themeSwitcherEl.addEventListener('click', (e) => {
        const option = e.target.closest('.theme-option');
        if (option && option.dataset.theme) {
          applyTheme(option.dataset.theme);
          hideDropdown();
        }
        e.stopPropagation();
      });
    }

    // 点击页面其他地方关闭下拉菜单
    document.addEventListener('click', () => {
      hideDropdown();
    });
  };

  /**
   * 获取当前主题
   */
  const getTheme = () => currentTheme;
  const getThemes = () => Array.from(themes, ([id, option]) => ({
    id,
    name: option.lastElementChild.textContent.trim(),
  }));

  /**
   * 设置主题（供外部调用）
   */
  const setTheme = (theme) => {
    applyTheme(theme);
  };

  // 三维场景按需启动，所有主题共用一组监听器。切换场景前先释放上一张画布。
  const scenes = new Map();
  const registerScene = (theme, start) => scenes.set(theme, start);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let activeScene;
  let stopScene;

  const syncScene = () => {
    const visible = !document.hidden && !reducedMotion.matches &&
      !document.body.classList.contains('has-wallpaper');
    const next = visible ? scenes.get(currentTheme) : undefined;
    if (next === activeScene) return;
    stopScene?.();
    activeScene = next;
    stopScene = next?.();
  };

  window.addEventListener('load', () => {
    // 初始壁纸和主题都就绪后才需要分配 WebGL 上下文。
    const observer = new MutationObserver(syncScene);
    observer.observe(document.body, { attributeFilter: ['class'] });
    document.addEventListener('themechange', syncScene);
    reducedMotion.addEventListener('change', syncScene);
    document.addEventListener('visibilitychange', syncScene);
    syncScene();
  }, { once: true });

  return {
    init,
    getTheme,
    getThemes,
    setTheme,
    registerScene,
  };
})();

// 脚本在顶栏之后加载，首帧即使用已保存的主题。
ThemeSwitcher.init();

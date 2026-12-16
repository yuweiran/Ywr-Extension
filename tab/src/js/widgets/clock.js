(function () {
  if (typeof WidgetRegistry === "undefined") return;

  const greeting = (h) =>
    h < 5 ? "夜深了" : h < 9 ? "早上好" : h < 12 ? "上午好" : h < 14 ? "中午好" : h < 18 ? "下午好" : h < 23 ? "晚上好" : "夜深了";

  const setText = (node, value) => {
    if (node.textContent !== value) node.textContent = value;
  };

  const render = (slot) => {
    // 保留时钟及其两侧的装饰，只更新变化的数字和文字。
    slot.innerHTML = `
      <div class="clock-greeting"></div>
      <div class="clock-time"><time><span></span><span></span>:<span></span><span></span></time></div>
      <div class="clock-date"></div>`;
    const salutation = slot.querySelector(".clock-greeting");
    const time = slot.querySelector("time");
    const digits = time.children;
    const date = slot.querySelector(".clock-date");
    const paint = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const week = "日一二三四五六"[now.getDay()];
      setText(salutation, greeting(now.getHours()));
      if (time.dateTime !== `${hh}:${mm}`) {
        time.dateTime = `${hh}:${mm}`;
        const value = hh + mm;
        for (let i = 0; i < digits.length; i++) setText(digits[i], value[i]);
      }
      setText(date, `${now.getMonth() + 1}月${now.getDate()}日 周${week}`);
    };
    paint();
    slot.__clockTimer = setInterval(paint, 30000);
  };

  WidgetRegistry.register({
    id: "clock",
    title: "时钟",
    icon: "🕐",
    zones: ["topbar", "hero"],
    render,
    dispose: (slot) => clearInterval(slot.__clockTimer),
  });
})();

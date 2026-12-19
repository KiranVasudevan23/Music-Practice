// Moves the song up the screen slowly and smoothly.
(function (root) {
  // box: the scrolling area. content: what is inside it. onChange: called when it starts or stops.
  function createScroller(box, content, onChange) {
    let playing = false, speed = 12, position = 0, lastSet = 0, lastTime = 0;
    let touching = false, waitUntil = 0;

    // Speed is tied to text size, so bigger text scrolls faster to match.
    const pixelsPerSecond = () => speed * 0.04 * parseFloat(getComputedStyle(content).fontSize);
    const end = () => box.scrollHeight - box.clientHeight;
    const secondsLeft = () => Math.max(0, end() - box.scrollTop) / pixelsPerSecond();

    function frame(now) {
      if (!playing) return;
      const elapsed = Math.min(now - lastTime, 100) / 1000;
      lastTime = now;
      // If you drag the page yourself, wait for that to finish, then carry on from there.
      const moved = Math.abs(box.scrollTop - lastSet) > 1.5;
      if (moved) waitUntil = now + 400;
      if (touching || now < waitUntil) {
        position = lastSet = box.scrollTop;
        content.style.transform = '';
      } else {
        position += elapsed * pixelsPerSecond();
        if (position >= end()) { box.scrollTop = end(); stop(); return; }
        // Browsers scroll in whole pixels, so shift the content by the leftover fraction.
        lastSet = Math.floor(position);
        box.scrollTop = lastSet;
        content.style.transform = `translateY(${lastSet - position}px)`;
      }
      requestAnimationFrame(frame);
    }

    function start() {
      if (playing || end() <= 0) return;
      if (box.scrollTop >= end() - 2) box.scrollTop = 0;
      playing = true;
      position = lastSet = box.scrollTop;
      waitUntil = 0;
      lastTime = performance.now();
      requestAnimationFrame(frame);
      onChange(true);
    }
    function stop() {
      if (!playing) return;
      playing = false;
      content.style.transform = '';
      onChange(false);
    }

    box.addEventListener('touchstart', () => { touching = true; }, { passive: true });
    for (const type of ['touchend', 'touchcancel']) {
      box.addEventListener(type, event => {
        touching = event.touches.length > 0;
        waitUntil = performance.now() + 150;
      }, { passive: true });
    }

    return {
      start, stop, secondsLeft,
      toggle: () => playing ? stop() : start(),
      setSpeed: value => { speed = value; },
    };
  }
  root.createScroller = createScroller;
})(this);

// Keyboard + mouse input. Keys are read as a live set so holding Up and
// Left together steers while accelerating; clicks are delivered as canvas
// coordinates for the button registry the renderer rebuilds every frame.
export function createInput() {
  return {
    keys: new Set(),
    mouse: { x: 0, y: 0, clicked: null },
    paused: false,
  };
}

export function attachInput(input, canvas, onKey) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.key)) e.preventDefault();
    if (!e.repeat) {
      input.keys.add(e.key.toLowerCase());
      if (onKey) onKey(e.key.toLowerCase());
    }
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.clicked = {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  });
}

// Driving input from the key set: throttle, brake, steer in [-1, 1].
export function drivingInput(input) {
  const k = input.keys;
  const throttle = (k.has('arrowup') || k.has('w')) ? 1 : 0;
  const brake = (k.has('arrowdown') || k.has('s') || k.has(' ')) ? 1 : 0;
  const steer = ((k.has('arrowleft') || k.has('a')) ? -1 : 0) + ((k.has('arrowright') || k.has('d')) ? 1 : 0);
  return { throttle, brake, steer };
}

export function takeClick(input) {
  const c = input.mouse.clicked;
  input.mouse.clicked = null;
  return c;
}

// Keyboard state keyed by physical key (KeyboardEvent.code). Phaser's own key objects can't tell
// left Shift from right Shift, and three players share this keyboard, so we track keys ourselves.
const down = new Set<string>();
const pressed = new Set<string>(); // keys that went down since the last clearPressed()

// Keys the browser would otherwise scroll or search with
const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Quote', 'Tab']);

window.addEventListener('keydown', (e) => {
  if (!e.repeat) pressed.add(e.code);
  down.add(e.code);
  if (BLOCK.has(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => down.delete(e.code));
window.addEventListener('blur', () => {
  down.clear();
  pressed.clear();
});

export const isDown = (code: string) => down.has(code);
export const wasPressed = (code: string) => pressed.has(code);
export const clearPressed = () => pressed.clear();

// Exposed on window (local dev only) so the balance bots can press keys
if (location.hostname === 'localhost') (window as unknown as { __input: unknown }).__input = { down, pressed };

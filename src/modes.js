// modes.js: the player is in exactly one movement mode at a time: 'foot', 'bike', 'scooter', 'canoe', 'pounce' and
// 'fall' (flying), 'swing' (on the lasso). Entering a mode ends the previous one; onChange(from, to, data) lets the world react (seat the player on
// a bike, put it back down). Pure: tests/js/modes.test.mjs.
export function createModes(onChange = () => {}) {
  let current = 'foot', data = null;
  return {
    get current() { return current; },
    get data() { return data; },
    enter(mode, d = null) {
      if (mode === current) return;
      const from = current; current = mode; data = d;
      onChange(from, mode, d);
    },
    exit() { this.enter('foot'); },
  };
}

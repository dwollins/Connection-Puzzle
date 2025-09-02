<script lang="ts">
  export let spotImage: string = "/images/HealthSpaces_Icon6_circle.png";

  const PATTERN_SCALE = 2.0;
  const SIZE_MIN_PX   = 12;   // +20% bigger than original 10
  const SIZE_MAX_PX   = 20;   // +20% bigger than original 16

  let seed = 1234567;
  const rand = () => (seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32;
  const rnd = (min: number, max: number) => min + (max - min) * rand();

  type Spot = {
    i: number; x: number; y: number; size: number; dx: number; dy: number;
    rotOriginX: number; rotOriginY: number; delay: number; duration: number;
  };

  const SPOT_COUNT = 52;

  function buildSpots(): Spot[] {
    const raw: {left: number; top: number; i: number}[] = [];

    for (let i = 1; i <= SPOT_COUNT; i++) {
      let left = 0, top = 0;
      if (i <= 20)      { left = -25 + i * 12;  top = 50; }
      else if (i <= 40) { left = -255 + i * 12; top = -12; }
      else if (i <= 46) { left = 204;           top = -488 + i * 12; }
      else              { left = -10;           top = -568 + i * 12; }
      raw.push({ i, left, top });
    }

    // --- Center the pattern ---
    const xs = raw.map(p => p.left);
    const ys = raw.map(p => p.top);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    const spots: Spot[] = [];
    for (const { i, left, top } of raw) {
      const x = (left - cx) * PATTERN_SCALE;
      const y = (top - cy) * PATTERN_SCALE;

      const size = Math.floor(rnd(SIZE_MIN_PX, SIZE_MAX_PX));

      // Motion vectors, slowed down by 25%
      let dx = 0, dy = 0;
      if (i <= 20)      { dx = (-20 + i * 2) * PATTERN_SCALE * 0.75; dy = 30 * PATTERN_SCALE * 0.75; }
      else if (i <= 40) { dx = (-50 + i * 2) * PATTERN_SCALE * 0.75; dy = -30 * PATTERN_SCALE * 0.75; }
      else if (i <= 45) { dx = 40 * PATTERN_SCALE * 0.75;            dy = (-86 + i * 2) * PATTERN_SCALE * 0.75; }
      else              { dx = -40 * PATTERN_SCALE * 0.75;           dy = (-99 + i * 2) * PATTERN_SCALE * 0.75; }

      const rotOriginX = (90 + Math.floor(rnd(-10, 0))) * PATTERN_SCALE;
      const rotOriginY = (20 + Math.floor(rnd(-10, 0))) * PATTERN_SCALE;
      const delay = +((rnd(0.1, 1.0))).toFixed(2);
      const duration = +((rnd(0.5, 1.2))).toFixed(2);

      spots.push({ i, x, y, size, dx, dy, rotOriginX, rotOriginY, delay, duration });
    }
    return spots;
  }

  const spots = buildSpots();
</script>

<div class="fbutton">
  <label class="inner">
    <span class="t">Click to Run</span>
    <div class="cloud">
      {#each spots as s}
        <span
          class="spots"
          style="
            --x: {s.x}px;
            --y: {s.y}px;
            --size: {s.size}px;
            --dx: {s.dx}px;
            --dy: {s.dy}px;
            --ox: {s.rotOriginX}px;
            --oy: {s.rotOriginY}px;
            --delay: {s.delay}s;
            --dur: {s.duration}s;
            --spot-img: url('{spotImage}');
          "
        />
      {/each}
    </div>
  </label>
</div>

<style>
  .fbutton {
    position: relative;
    width: 260px;
    height: 100px;
    margin: 3rem auto;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .inner {
    position: relative;
    width: 240px; height: 56px;
    border-radius: 10px;
    border: 3px solid #000;
    background: #fff;
    color: #000;
    text-align: center;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    z-index: 1;
  }
  .inner span.t { font-size: 14px; z-index: 2; }

  /* Cloud centered exactly over button */
  .cloud {
    position: absolute;
    left: 50%; top: 50%;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }

  .spots {
    position: absolute;
    width: var(--size); height: var(--size);
    left: var(--x); top: var(--y);
    margin-left: calc(var(--size) / -2);
    margin-top:  calc(var(--size) / -2);
    background-image: var(--spot-img);
    background-size: contain;
    background-repeat: no-repeat;
    opacity: 0;
  }
  .inner:hover .spots {
    animation: spot-fly var(--dur) var(--delay) linear infinite;
  }

  @keyframes spot-fly {
    from { opacity: 0; transform: translate(0,0); }
    to   { opacity: .9; transform: translate(var(--dx), var(--dy)); }
  }
</style>



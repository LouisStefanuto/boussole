// Calculs sur les grilles d'altitude et de hauteur (ligne 0 au nord).

export interface Grid {
  data: Float32Array;
  cols: number;
  rows: number;
}

export type Segment = [number, number, number, number];

/** Flou gaussien séparable. Les pixels sans donnée (NaN) prennent la moyenne. */
export function smooth({ data, cols, rows }: Grid, sigma: number): Grid {
  let sum = 0;
  let count = 0;
  for (const v of data) {
    if (!Number.isNaN(v)) {
      sum += v;
      count++;
    }
  }
  const mean = count ? sum / count : 0;
  const radius = Math.floor(3 * sigma);
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma ** 2)));
  const total = kernel.reduce((a, b) => a + b, 0);

  const pass = (input: Float32Array, dx: number, dy: number) => {
    const output = new Float32Array(input.length);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let value = 0;
        for (let k = -radius; k <= radius; k++) {
          const i = Math.min(cols - 1, Math.max(0, x + k * dx));
          const j = Math.min(rows - 1, Math.max(0, y + k * dy));
          value += kernel[k + radius] * input[j * cols + i];
        }
        output[y * cols + x] = value / total;
      }
    }
    return output;
  };

  const filled = data.map((v) => (Number.isNaN(v) ? mean : v));
  return { data: pass(pass(filled, 1, 0), 0, 1), cols, rows };
}

/** Segments de la courbe de niveau `level` (carrés marchants), en cellules. */
export function contour({ data, cols, rows }: Grid, level: number): Segment[] {
  const segments: Segment[] = [];
  for (let y = 0; y < rows - 1; y++) {
    for (let x = 0; x < cols - 1; x++) {
      const a = data[y * cols + x]; // haut gauche
      const b = data[y * cols + x + 1]; // haut droit
      const c = data[(y + 1) * cols + x + 1]; // bas droit
      const d = data[(y + 1) * cols + x]; // bas gauche
      // La plupart des cellules ne sont traversées par aucune courbe.
      if (a > level === b > level && b > level === c > level && c > level === d > level) continue;
      const points: [number, number][] = [];
      if (a > level !== b > level) points.push([x + (level - a) / (b - a), y]);
      if (b > level !== c > level) points.push([x + 1, y + (level - b) / (c - b)]);
      if (d > level !== c > level) points.push([x + (level - d) / (c - d), y + 1]);
      if (a > level !== d > level) points.push([x, y + (level - a) / (d - a)]);
      for (let i = 0; i + 1 < points.length; i += 2) segments.push([...points[i], ...points[i + 1]]);
    }
  }
  return segments;
}

export function contourLevels({ data }: Grid, interval: number): number[] {
  let min = Infinity;
  let max = -Infinity;
  for (const v of data) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const levels: number[] = [];
  for (let k = Math.floor(min / interval) + 1; k * interval < max; k++) levels.push(k * interval);
  return levels;
}

/** Pixels au-dessus du seuil, dépoussiérés par un vote majoritaire sur 5 × 5. */
export function mask({ data, cols, rows }: Grid, threshold: number): Uint8Array {
  const above = Uint8Array.from(data, (v) => (v > threshold ? 1 : 0));
  const across = new Uint8Array(above.length);
  const result = new Uint8Array(above.length);
  const clamp = (v: number, max: number) => (v < 0 ? 0 : v > max ? max : v);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      for (let k = -2; k <= 2; k++) across[y * cols + x] += above[y * cols + clamp(x + k, cols - 1)];
    }
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let votes = 0;
      for (let k = -2; k <= 2; k++) votes += across[clamp(y + k, rows - 1) * cols + x];
      result[y * cols + x] = votes >= 13 ? 1 : 0;
    }
  }
  return result;
}

/**
 * How pigeons really fly. Two regimes: slow flight after taking off and before landing, read off published measurements,
 * and cruising flight, after photographs of rock doves on the move.
 *
 * Slow wingbeat: Shen et al. 2024, "Characterization of Wing Kinematics by Decoupling Joint Movement in the Pigeon",
 *   Biomimetics 9, 555, figure 6. Free flight at 6.1 m/s, mean of 24 beats, sampled here every 5 % of the cycle.
 * Slow body, tail and stroke plane: Berg & Biewener 2010, "Wing and body kinematics of takeoff and landing flight in the
 *   pigeon", J. Exp. Biol. 213, 1651-1658, figures 3, 6 and 7.
 *
 * Cycle position 0 = wings at the top. Downstroke until 0.5, upstroke until 1. Degrees.
 */
const FLAP = [66, 63, 56, 46, 35, 23, 10, -2, -12, -17.5, -19.5, -17, -10, 0, 12, 26, 39, 51, 60, 65]; // arm above the stroke plane's middle: high and lopsided, never far below the body
const BEND = [4, 11, 17, 19.5, 19, 15, 7, -4, -18, -33, -48, -62, -72, -79, -81, -77, -66, -49, -31, -12]; // hand against arm: bows up under load, hangs right down on the way up
const FOLD = [11, 6, 0, -4.5, -8.5, -11.5, -14.5, -17.5, -19.5, -20.5, -20.5, -20, -19.5, -18.5, -16.5, -12.5, -4, 5.5, 11, 13]; // hand forward (+) or back (-)
const TWIST_ARM = [-2, -3.5, -3.5, -2.5, 0, 3, 6.5, 11, 16, 20.5, 23.5, 26, 27, 26.5, 24.5, 21.5, 17, 12.5, 7.5, 3]; // leading edge up (+)
const TWIST_HAND = [-12, -18, -21, -22.5, -21, -16, -6, 6, 19, 32, 44, 52, 57, 58.5, 57, 51, 40, 26, 11, -1];

/** Attitude in cruising flight, after photographs: body 6 degrees up, head tipped 19 degrees forward so that crown, nape and back make one line, tail closed and in line. */
export const CRUISE = { nose: 6, head: 0.332, relax: 0.54, tail: -0.46 };

/**
 * Cruising wingbeat, every 10 % of the cycle. The wing sweeps down as one broad blade with its chord along the flight path.
 * On the way up elbow and wrist fold, the hand trails behind, and the tip opens again just before the top.
 */
const FLY = {
  flap: [68, 57, 32, 1, -26, -38, -26, 2, 35, 59], bend: [5, 11, 14, 11, 1, -18, -42, -56, -42, -12], fold: [3, 5, 4, 1, -6, -19, -37, -50, -38, -11],
  flex: [0.04, 0.01, 0, 0, 0.04, 0.14, 0.32, 0.42, 0.31, 0.12], arm: [0, -4, -6, -5, -1, 4, 8, 8, 6, 2], hand: [-4, -10, -14, -12, -4, 6, 13, 14, 9, 2],
};

const RAD = Math.PI / 180, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Smooth periodic lookup. */
function at(T, c) { const N = T.length, f = (((c % 1) + 1) % 1) * N, i = Math.floor(f), t = f - i, p = T[(i + N - 1) % N], q = T[i % N], r = T[(i + 1) % N], s = T[(i + 2) % N]; return q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))); }

const out = { flap: 0, bend: 0, fold: 0, twist: 0, hand: 0, flex: 0 };
/** Wing joints in radians at cycle position c. `size` scales the stroke, `pace` 0..1 goes from slow to cruising flight. The chord's setting on the body is 20 degrees when slow, 31 when cruising (the wing is modelled level on a standing bird). */
export function wingbeat(c, size = 1, pace = 1) {
  const arm = at(TWIST_ARM, c), mix = (slow, fast) => lerp(slow, fast, pace) * RAD, A = at(FLY.arm, c);
  out.flap = mix(22 + (at(FLAP, c) - 22) * size, 14 + (at(FLY.flap, c) - 14) * size); out.bend = mix(at(BEND, c), at(FLY.bend, c)); out.fold = mix(at(FOLD, c), at(FLY.fold, c));
  // in slow flight the hand is washed out: more nose-down than the arm going down, wide open going up
  out.twist = mix(-20 - arm, -31 - A); out.hand = mix(-(12 + at(TWIST_HAND, c) - arm), -(at(FLY.hand, c) - A)); out.flex = lerp(0.05 + 0.42 * ss(0.42, 0.7, c) * ss(1, 0.82, c), at(FLY.flex, c), pace); return out;
}

/** What the body does within one beat: nose highest as the downstroke starts, lowest at mid-downstroke (at its end when taking off), a small rise and a surge. */
export function bodybeat(c, leaving = 0) {
  const lo = lerp(0.28, 0.45, leaving), x = (((c - 0.02) % 1) + 1) % 1, d = lo - 0.02;
  return { nose: x < d ? Math.cos((Math.PI * x) / d) : -Math.cos((Math.PI * (x - d)) / (1 - d)), rise: Math.cos(TAU * (c - 0.12)), surge: Math.cos(TAU * (c - 0.95)) };
}

/** Body axis above the horizon (wing root to rump), in degrees, for a climb angle in degrees. */
export const bodyAngle = (pace, path) => lerp(19 + path * 0.4, CRUISE.nose + clamp(path, -14, 42) * 0.5, pace);
export const TAKEOFF = -6, LANDING = 70; // degrees: mean of the first wingbeats, last wingbeat before touchdown
/** Lean of the stroke plane from upright on the standing bird, whose body rises 33.8 degrees: wings row from up and back to down and forward, almost upright when cruising. */
export const strokeLean = (pace) => lerp(76, 40, pace) * RAD;
export const GLIDE_SEAT = -31 * RAD;
/** Tail against the body: pressed down and spread to 150 degrees when slow, closed and in line when cruising. */
export const tailPitch = (pace) => lerp(-0.66, CRUISE.tail, pace);
export const tailFan = (pace) => lerp(0.85, 0.07, pace);

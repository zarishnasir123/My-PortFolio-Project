import styles from "./Loader.module.css";

/**
 * The name as strokes of a pen, in the order in which the pen writes them, each with
 * its length. The lettering is drawn for this site and is not a font, so it does not
 * change with the name in the database.
 */
const FIRST_NAME: Stroke[] = [
  [
    "M48-107C59-116 68-119 78-119C95-119 108-111 126-111C136-111 143-113 149-117C120-92 100-66 75-38C62-24 50-15 36-4C48-14 58-20 70-20C84-20 92-8 108-8C130-8 147-29 155-47",
    409,
  ],
  [
    "M229-55C223-61 217-62 211-62C192-62 177-39 177-21C177-12 181-7 188-7C205-7 224-33 241-59C233-40 229-27 229-17C229-10 232-7 238-7C250-7 262-19 275-32",
    280,
  ],
  ["M288-60C283-45 275-25 268-7C274-28 287-58 309-61C316-62 321-59 323-52", 146],
  ["M356-58C347-38 339-25 339-15C339-9 343-7 349-7C361-7 373-19 385-31", 105],
  ["M409-62C399-62 394-58 397-52C402-43 425-38 425-21C425-9 410-6 398-6C388-6 381-10 376-17", 123],
  [
    "M495-119C479-88 453-38 436-6C451-34 469-62 493-62C508-62 504-49 496-37C488-25 485-19 485-13C485-8 489-6 495-6C509-6 523-19 535-31",
    333,
  ],
];
const LAST_NAME: Stroke[] = [
  [
    "M54 36C52 43 48 51 44 59C51 47 59 35 69 35C76 35 74 40 70 46C66 51 65 54 65 56C65 59 67 59 70 59C75 59 79 55 84 49",
    114,
  ],
  [
    "M108 38C105 35 103 35 100 35C92 35 85 45 85 53C85 57 87 59 90 59C97 59 106 48 113 36C110 44 108 50 108 55C108 58 109 59 112 59C117 59 122 54 128 48",
    123,
  ],
  ["M148 35C143 35 141 37 143 39C145 43 155 45 155 53C155 58 148 59 143 59C139 59 136 58 133 55", 54],
  ["M169 37C165 45 162 51 162 55C162 58 163 59 166 59C171 59 176 54 182 48", 46],
  ["M194 36C192 42 188 51 185 59C188 50 194 37 203 35C206 35 209 36 209 39", 64],
];
const TRAIL = "M232 57C262 40 292 40 320 53S380 68 410 52S450 40 468 40";
const HEART = "M0 10C-7 4-11 0-11-5C-11-9-8-11-5.5-11C-3-11-1-9.5 0-7.5C1-9.5 3-11 5.5-11C8-11 11-9 11-5C11 0 7 4 0 10Z";
const CURSOR = "M-8-14 12 4 2 5 7 16 2 18-3 7-9 13Z";

type Stroke = [path: string, length: number];

/** When the pen starts, in seconds, and how far it gets in one second. */
const PEN_START = 0.1;
const PEN_SPEED = 1350;

/** The pen moves at an even speed, so a longer stroke takes longer. */
const MOMENTS = [...FIRST_NAME, ...LAST_NAME].map((stroke, index, all) => {
  const before = all.slice(0, index).reduce((sum, [, length]) => sum + length, 0);
  return {
    animationDelay: `${(PEN_START + before / PEN_SPEED).toFixed(2)}s`,
    animationDuration: `${(stroke[1] / PEN_SPEED).toFixed(2)}s`,
  };
});

/**
 * The first thing a visitor sees: a curtain on which the name writes itself. Then the
 * curtain goes up.
 *
 * All of it is CSS with fixed times. So it also ends without JavaScript, on a slow
 * connection and when something else fails, and it can never keep the page closed.
 */
export default function Loader() {
  return (
    <div className={styles.curtain} aria-hidden>
      {/* data-wait: heavy work waits until everything in here has come to rest. */}
      <svg className={styles.logo} viewBox="20 -134 532 212" data-wait>
        <g strokeWidth="17">
          {FIRST_NAME.map(([path], index) => (
            <path key={path} className={styles.stroke} d={path} pathLength={1} style={MOMENTS[index]} />
          ))}
        </g>
        <g strokeWidth="8">
          {LAST_NAME.map(([path], index) => (
            <path
              key={path}
              className={styles.stroke}
              d={path}
              pathLength={1}
              style={MOMENTS[FIRST_NAME.length + index]}
            />
          ))}
        </g>
        <circle className={styles.dot} cx="172" cy="21" r="4.6" />

        <g transform="translate(369 -90) rotate(10) scale(1.5)">
          <path className={styles.heart} d={HEART} />
        </g>
        <g transform="translate(398 -109) rotate(24) scale(0.9)">
          <path className={styles.heart} d={HEART} />
        </g>

        {/* The dots lie still. What moves along the line is the hole through which they show. */}
        <mask id="loader-trail" maskUnits="userSpaceOnUse" x="220" y="20" width="260" height="60">
          <path className={styles.trailHole} d={TRAIL} pathLength={1} />
        </mask>
        <path className={styles.trail} d={TRAIL} mask="url(#loader-trail)" />
        <path className={styles.cursor} d={CURSOR} />
      </svg>
    </div>
  );
}

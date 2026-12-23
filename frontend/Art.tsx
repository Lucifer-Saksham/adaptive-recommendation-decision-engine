import type { Item } from "./logic";
const red = "#e94a2b",
  paper = "#fff9e9",
  blue = "#294ba0",
  green = "#486947",
  ink = "#22251f",
  pink = "#ef9e9c",
  gold = "#f4b73c";
function Bloom({
  x,
  y,
  r,
  color = red,
}: {
  x: number;
  y: number;
  r: number;
  color?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 30})`} fill={color}>
      {Array.from({ length: 9 }, (_, i) => (
        <ellipse
          key={i}
          rx="9"
          ry="17"
          cy="-16"
          transform={`rotate(${40 * i})`}
        />
      ))}
      <circle r="8" fill={ink} />
    </g>
  );
}
function Tote({ c = red, spot = true }: { c?: string; spot?: boolean }) {
  return (
    <g>
      <path
        d="M109 81 Q111 -16 157 17 Q179 31 181 75"
        fill="none"
        stroke={ink}
        strokeWidth="9"
      />
      <path d="M65 67L187 52 209 59 228 173 191 188 60 169Z" fill={c} />
      <path d="M187 52L209 59 228 173 191 188Z" opacity=".25" />
      <path
        d="M208 60L204 165 190 187"
        fill="none"
        stroke={ink}
        opacity=".5"
        strokeWidth="2"
      />
      {Array.from({ length: 20 }, (_, i) => (
        <circle
          key={i}
          cx={80 + (i % 4) * 29 + (Math.floor(i / 4) % 2) * 7}
          cy={79 + Math.floor(i / 4) * 21 - (i % 4) * 1.9}
          r={spot ? 6 : 3}
          fill={paper}
        />
      ))}
      <path
        d="M95 71Q85 19 119 12Q153 5 156 64"
        stroke={c}
        strokeWidth="10"
        fill="none"
      />
      <path
        d="M95 71Q85 19 119 12Q153 5 156 64"
        stroke={ink}
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M67 73L186 59"
        stroke={paper}
        strokeDasharray="3 3"
        fill="none"
      />
    </g>
  );
}
function Mug({ c = green }) {
  return (
    <g>
      <path
        d="M184 74C257 41 240 149 177 142"
        fill="none"
        stroke={c}
        strokeWidth="16"
      />
      <path
        d="M70 58L79 149Q86 185 174 165Q192 161 194 140L201 58Z"
        fill={paper}
      />
      {Array.from({ length: 6 }, (_, j) => (
        <path
          key={j}
          d={`M${71 + j * 22} 59 l10 1 -2 100 -9 -5Z`}
          transform={`rotate(${(j - 3) * 1.8} ${71 + j * 22} 59)`}
          fill={c}
        />
      ))}
      <ellipse cx="135" cy="59" rx="66" ry="17" fill={c} />
      <ellipse cx="135" cy="60" rx="59" ry="12" fill="#dfc9a5" />
      <ellipse cx="135" cy="64" rx="54" ry="8" fill="#73412e" />
    </g>
  );
}
function Vessel({ c = blue }) {
  return (
    <g>
      <path
        d="M111 49Q134 56 169 49L165 82Q238 112 185 178Q148 194 95 178Q45 118 115 82Z"
        fill={c}
      />
      <ellipse cx="140" cy="49" rx="29" ry="6" fill={ink} />
      {[0, 1, 2].map((k) => (
        <path
          key={k}
          d={`M${82 + k * 2} ${116 + 22 * k}q15 -15 29 0t29 0t29 0t29 0`}
          fill="none"
          stroke={paper}
          strokeWidth="6"
        />
      ))}
    </g>
  );
}
export function Still() {
  return (
    <svg className="still" viewBox="0 0 500 270" aria-hidden="true">
      <ellipse
        cx="261"
        cy="242"
        rx="221"
        ry="12"
        fill="#cc8d48"
        opacity=".23"
      />
      <g transform="translate(219 30) rotate(8 146 100) scale(1.12)">
        <Tote />
      </g>
      <path
        d="M193 139Q169 62 122 48M195 132Q195 86 238 29M195 143Q240 76 288 85M193 135Q163 88 84 103M196 125L189 13"
        fill="none"
        stroke={green}
        strokeWidth="4"
      />
      <path
        fill={green}
        d="M175 101Q113 99 87 67Q137 67 175 101M202 101Q200 61 254 51Q242 86 202 101M211 111Q246 81 271 110Q231 130 211 111M187 76Q156 64 154 16Q185 26 187 76M143 110Q94 151 63 116Q105 112 143 110"
      />
      <Bloom x={121} y={51} r={32} />
      <Bloom x={239} y={33} r={25} color={gold} />
      <Bloom x={283} y={82} r={20} />
      <Bloom x={187} y={26} r={21} color={pink} />
      <g transform="translate(46 44) scale(1.08)">
        <Vessel />
      </g>
      <g transform="translate(191 138) scale(.66)">
        <Mug c={green} />
      </g>
      <path
        d="M72 154q-5 22-21 24 19 2 21 25 3-21 19-25-17-4-19-24M391 20q-3 15-16 18 14 2 16 17 3-15 16-17-13-3-16-18M465 119q-3 15-15 16 13 3 15 16 3-14 14-16-13-2-14-16"
        fill={ink}
      />
      <path
        d="M323 240q32-36 65-4t65-1"
        stroke={ink}
        strokeWidth="2"
        fill="none"
      />
      <circle cx="445" cy="226" r="13" fill={gold} />
    </svg>
  );
}
function Stand() {
  return (
    <g>
      <path d="M141 35v142" stroke="#aa7729" strokeWidth="5" />
      <circle
        cx="141"
        cy="24"
        r="13"
        stroke="#ac792b"
        fill="none"
        strokeWidth="5"
      />
      {[0, 1, 2].map((j) => (
        <g
          key={j}
          transform={`translate(141 ${54 + 52 * j}) scale(${0.6 + j * 0.24} 1)`}
        >
          <path
            d="M-94 0 Q-73 42 0 31Q78 35 94 0"
            fill={[pink, "#88b7ac", paper][j]}
          />
          <ellipse
            rx="94"
            ry="16"
            fill={paper}
            stroke="#b0823d"
            strokeWidth="2"
          />
          <ellipse rx="73" ry="12" fill="none" stroke={green} />
          {[-76, -55, -32, 0, 32, 55, 76].map((x) => (
            <Bloom
              key={x}
              x={x}
              y={20 - Math.abs(x) * 0.13}
              r={5}
              color={j === 0 ? paper : red}
            />
          ))}
          <path d="M0 -27V1" stroke="#a97626" strokeWidth="5" />
        </g>
      ))}
    </g>
  );
}
function Lantern({ c = paper }) {
  return (
    <g>
      <path
        d="M138 -3Q147 17 142 46"
        fill="none"
        stroke={ink}
        strokeWidth="2"
      />
      <path
        d="M143 187Q-8 82 82 44Q116 30 142 62Q188 11 224 66Q252 113 143 187Z"
        fill="#b88e69"
        stroke={ink}
        strokeWidth="2"
      />
      <path
        d="M140 181Q-1 83 81 43Q115 31 140 61Q183 12 219 63Q248 105 140 181Z"
        fill={c}
        stroke={ink}
        strokeWidth="2"
      />
      <path
        d="M140 169Q18 82 86 52Q114 41 141 76Q180 23 212 70Q231 103 140 169Z"
        fill="none"
        stroke="#b09374"
        strokeWidth="3"
        strokeDasharray="2 5"
      />
      <path
        d="M141 145Q65 96 105 82Q123 74 141 95Q168 64 185 91Q198 110 141 145"
        fill="#a86139"
      />
      <path d="M111 121h59l-10 12h-38" fill={gold} />
      <path d="M140 120Q126 113 144 94Q158 117 140 120" fill={paper} />
      <path
        d="M140 48Q98 11 110 44L137 49 112 70M142 47Q179 10 171 40L145 48 166 65"
        stroke={red}
        strokeWidth="5"
        fill="none"
      />
    </g>
  );
}
function Cases() {
  return (
    <g>
      {[0, 1, 2].map((j) => (
        <g
          key={j}
          transform={`translate(${[25, -18, 84][j]} ${[4, 85, 104][j]}) rotate(${j === 0 ? 9 : -8} 120 50) scale(.83)`}
        >
          <path
            d="M55 28L75 94Q134 116 185 94L205 28Z"
            fill={[red, blue, red][j]}
          />
          {Array.from({ length: 12 }, (_, i) => (
            <g key={i}>
              <path
                d={`M${60 + i * 12.7} 28 L${78 + i * 9.6} 94`}
                stroke={ink}
                opacity=".26"
                strokeWidth="3"
              />
              <circle
                cx={72 + i * 10.5}
                cy={56 + (i % 2) * 21}
                r="5.5"
                fill={paper}
              />
            </g>
          ))}
          <ellipse
            cx="130"
            cy="28"
            rx="75"
            ry="24"
            fill={paper}
            stroke="#bb8465"
            strokeWidth="3"
            strokeDasharray="3 4"
          />
          <ellipse cx="130" cy="28" rx="58" ry="15" fill="#eed7b7" />
        </g>
      ))}
    </g>
  );
}
function Bird() {
  return (
    <g>
      <path
        d="M124 131l-5 40-23 2m57-42 7 40 22 3"
        stroke={ink}
        fill="none"
        strokeWidth="4"
      />
      <path
        d="M85 71Q98 19 141 51Q161 85 239 63L197 103Q165 169 110 138Q70 118 85 71"
        fill={blue}
      />
      <path d="M83 65L51 81 86 88" fill={gold} />
      <circle cx="105" cy="65" r="6" fill={paper} />
      <path d="M113 90Q144 134 200 89Q143 62 113 90" fill={pink} />
      <path d="M126 89l38 9m-23-11 38 6" stroke={red} strokeWidth="3" />
    </g>
  );
}
function Box({ c = red }) {
  return (
    <g>
      <path fill={c} d="M56 71L142 48 225 74V153L142 185 56 152Z" />
      <path fill={ink} opacity=".2" d="M142 95L225 74V153L142 185Z" />
      <path fill={gold} d="M50 66L140 37 231 65 142 98Z" />
      <path
        d="M94 165V82L184 51M184 166V82L94 51M140 68Q64 10 110 18Q131 20 140 68Q151 2 181 20Q204 39 140 68"
        fill="none"
        stroke={paper}
        strokeWidth="11"
      />
    </g>
  );
}
function Jar({ c = blue }) {
  return (
    <g>
      <path
        d="M92 74Q108 -44 186 72"
        stroke={ink}
        strokeWidth="3"
        fill="none"
      />
      <path
        d="M90 62H190L197 163Q191 192 91 176L84 162Z"
        fill={paper}
        stroke={c}
        strokeWidth="3"
      />
      <path d="M94 119Q140 136 187 119V162Q136 186 94 161Z" fill={gold} />
      <path d="M140 138Q112 119 144 85Q163 119 140 138" fill={red} />
      <path d="M83 65Q140 80 197 65" fill="none" stroke={c} strokeWidth="13" />
      <path d="M102 87L101 145" stroke="white" strokeWidth="6" />
      <path
        d="M142 167Q123 156 128 148Q132 144 142 151Q158 138 157 151Q157 159 142 167"
        fill={paper}
      />
    </g>
  );
}
function Lunch({ c = red }) {
  return (
    <g>
      <path
        d="M104 63Q110 -8 164 14Q181 21 180 63"
        stroke={ink}
        strokeWidth="8"
        fill="none"
      />
      <path d="M64 57L184 44L213 63L223 161L175 182L47 166Z" fill={c} />
      <path d="M184 44L213 63L223 161L175 182Z" opacity=".24" />
      <path d="M61 74L184 63L210 83" stroke={ink} strokeWidth="4" fill="none" />
      <rect x="72" y="72" width="6" height="17" fill={gold} />
      {Array.from({ length: 15 }, (_, i) => (
        <circle
          key={i}
          fill={paper}
          r="6"
          cx={73 + (i % 5) * 22}
          cy={97 + Math.floor(i / 5) * 26 - (i % 2) * 4}
        />
      ))}
    </g>
  );
}
function Note({ c = green }) {
  return (
    <g transform="rotate(12 140 100)">
      <rect x="80" y="20" width="124" height="164" rx="7" fill={ink} />
      <rect x="82" y="15" width="120" height="164" rx="7" fill={paper} />
      <rect x="76" y="11" width="124" height="163" rx="7" fill={c} />
      <path d="M94 12V173" stroke={ink} strokeWidth="2" />
      <Bloom x={146} y={76} r={30} color={gold} />
      <path
        d="M146 106V147Q121 142 119 120Q139 120 146 147M146 127Q152 103 176 106Q172 128 146 127"
        fill={paper}
        stroke={paper}
        strokeWidth="2"
      />
    </g>
  );
}
function Berry() {
  return (
    <g>
      <path
        d="M63 71Q58 143 139 184Q212 147 212 73Q191 33 132 51Q79 35 63 71"
        fill={red}
      />
      <path
        d="M62 85Q140 112 212 85"
        fill="none"
        stroke={ink}
        strokeWidth="4"
      />
      {Array.from({ length: 18 }, (_, k) => (
        <ellipse
          key={k}
          cx={88 + (k % 6) * 18 + Math.floor(k / 6) * 8}
          cy={74 + Math.floor(k / 6) * 37}
          rx={3}
          ry={5}
          fill={k > 15 ? "transparent" : paper}
        />
      ))}
      <path
        d="M139 46Q107 18 79 40L113 51L93 67L133 60L154 79L157 57L192 58L166 43L184 24L143 39L150 9L133 8Z"
        fill={green}
      />
    </g>
  );
}
function Wick({ c = red }) {
  return (
    <g>
      <path d="M140 0V59" stroke={ink} strokeWidth="2" />
      <path
        d="M140 171C-12 52 100 5 140 75C189 6 277 63 140 171Z"
        fill="none"
        stroke={c}
        strokeWidth="19"
      />
      <path
        d="M140 171C-12 52 100 5 140 75C189 6 277 63 140 171Z"
        fill="none"
        stroke={paper}
        strokeDasharray="2 7"
        strokeWidth="15"
      />
      <Bloom x={83} y={73} r={16} />
    </g>
  );
}

export function Art({ item }: { item: Item }) {
  const t = item.title.toLowerCase(),
    n = Array.from(item.id).reduce((v, c) => v + c.charCodeAt(0), 0),
    c = t.includes("red")
      ? red
      : t.includes("pink")
        ? pink
        : t.includes("black")
          ? ink
          : [blue, red, green][n % 3];
  const [art, bg] = /strawberry/.test(t)
    ? [<Berry />, "#dbe3ca"]
    : /glass.*t-light|jar|candle/.test(t)
      ? [<Jar c={c} />, "#f1dcb6"]
      : /lunch bag/.test(t)
        ? [<Lunch c={c} />, "#dce5ed"]
        : /heart of wicker|metal heart|trellis/.test(t)
          ? [<Wick c={t.includes("wicker") ? "#9e6139" : c} />, "#efdfc6"]
          : /zinc/.test(t)
            ? [<Lantern c="#afbec5" />, "#dde8de"]
            : /notebook|paper|card|journal/.test(t) ||
                item.category === "Stationery"
              ? [<Note c={c} />, "#eddec9"]
              : /heart|t-light/.test(t) && !t.includes("case")
                ? [
                    <Lantern c={/white|wicker/.test(t) ? paper : c} />,
                    t.includes("red") ? "#dfdfef" : "#f5d7c9",
                  ]
                : /cakestand/.test(t)
                  ? [<Stand />, "#d8e5dc"]
                  : /bag|shopper/.test(t)
                    ? [<Tote c={c} spot={/spot/.test(t)} />, "#f6e3b8"]
                    : /case|bowl/.test(t)
                      ? [<Cases />, "#dbe4ee"]
                      : /bird/.test(t)
                        ? [<Bird />, "#f5e1bc"]
                        : /cup|mug|tea|kitchen/.test(
                              t + " " + item.category.toLowerCase(),
                            )
                          ? [<Mug c={c} />, "#e6e3cc"]
                          : /vase|flower|frame|decor/.test(
                                t + " " + item.category.toLowerCase(),
                              )
                            ? [<Vessel c={c} />, "#edd5c4"]
                            : [
                                <Box c={c} />,
                                ["#dce7da", "#f3d6cd", "#e1dfec"][n % 3],
                              ];
  return (
    <div className="print" style={{ background: String(bg) }}>
      <svg aria-hidden="true" viewBox="0 0 280 210">
        <ellipse
          cx="143"
          cy="184"
          rx="91"
          ry="7"
          fill="#533528"
          opacity=".12"
        />
        {art}
      </svg>
    </div>
  );
}

import { Fragment } from 'react'

type Point = [number, number, number]
const project = ([x, y, z]: Point) => [
  310 + x - y,
  109 + x * 0.34 + y * 0.45 - z,
]
const points = (p: Point[]) => p.map((v) => project(v).join(',')).join(' ')
function Box({
  x,
  y,
  z = 0,
  w,
  d,
  h,
  c,
}: {
  x: number
  y: number
  z?: number
  w: number
  d: number
  h: number
  c: [string, string, string]
}) {
  const a: Point = [x, y, z + h],
    b: Point = [x + w, y, z + h],
    e: Point = [x, y + d, z + h],
    f: Point = [x + w, y + d, z + h]
  return (
    <g strokeLinejoin="round" strokeWidth=".55">
      <polygon
        points={points([b, f, [x + w, y + d, z], [x + w, y, z]])}
        fill={c[2]}
        stroke={c[2]}
      />
      <polygon
        points={points([e, f, [x + w, y + d, z], [x, y + d, z]])}
        fill={c[1]}
        stroke={c[1]}
      />
      <polygon points={points([a, b, f, e])} fill={c[0]} stroke={c[0]} />
    </g>
  )
}
const wood: [string, string, string] = ['#e7b277', '#b68351', '#976a47']
const green: [string, string, string] = ['#60b799', '#398a77', '#24675b']
const red: [string, string, string] = ['#ff9b79', '#d76b54', '#b65544']
const cream: [string, string, string] = ['#fff5d9', '#f5e5c5', '#d7c5a5']
const dark: [string, string, string] = ['#5c7470', '#334e4b', '#283f40']
function Tree({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  const [a, b] = project([x, y, 0])
  return (
    <g transform={`translate(${a} ${b}) scale(${scale})`}>
      <ellipse cx="7" cy="0" rx="22" ry="7" fill="#6b8e77" opacity=".2" />
      <path fill="#8b6b49" d="M-4 0v-45h9V0l-5 2z" />
      <path fill="#357e66" d="M-26-46l6-30 17-16 23 10 11 32-11 22-24 4z" />
      <path fill="#63a77f" d="M-26-46l6-30 17-16 8 30-10 29z" />
      <path fill="#8ac396" d="M-20-76l17-16 23 10-15 20z" />
      <path stroke="#715a43" strokeWidth="3" fill="none" d="M0-12v-19l-10-10" />
    </g>
  )
}
function Person({ x, y, color }: { x: number; y: number; color: string }) {
  const [a, b] = project([x, y, 0])
  return (
    <g transform={`translate(${a} ${b})`}>
      <ellipse cx="4" cy="1" rx="11" ry="4" fill="#58786e" opacity=".24" />
      <path d="M-4-16v15m8-15V0" stroke="#344854" strokeWidth="4.5" />
      <path d="M-7-27l5-4 7 2 3 14-14 1z" fill={color} />
      <path d="M-6-25l-3 11m14-13 5 9" stroke="#dfab86" strokeWidth="3.5" />
      <path fill="#edbf99" d="M-5-39l9-1 2 8-5 5-6-4z" />
      <path fill="#654d43" d="M-6-39l3-4 8 1 2 5-9 1-1 6z" />
    </g>
  )
}
function Stall({
  level,
  offset = 0,
  stock,
}: {
  level: number
  offset?: number
  stock: number
}) {
  const w = level === 1 ? 110 : 142
  return (
    <g transform={`translate(${offset} 0)`}>
      <Box x={-60} y={-24} w={w} d={60} h={63} c={cream} />
      {Array.from({ length: 7 }, (_, i) => (
        <Box
          key={i}
          x={-59 + i * (w / 7)}
          y={36}
          w={w / 7 - 1}
          d={1}
          h={18}
          c={green}
        />
      ))}
      <Box x={-53} y={37} z={24} w={w - 14} d={2} h={32} c={dark} />
      {[0, 1].map((r) => (
        <Fragment key={r}>
          {Array.from({ length: Math.min(13, stock) }, (_, i) => (
            <Box
              key={i}
              x={-48 + i * 6}
              y={39}
              z={26 + r * 12}
              w={4}
              d={2}
              h={5 + (i % 3) * 2}
              c={[red, cream, green][(i + r) % 3]}
            />
          ))}
          <Box x={-50} y={40} z={24 + r * 12} w={w - 20} d={2} h={2} c={wood} />
        </Fragment>
      ))}
      <Box x={-61} y={36} z={20} w={w + 2} d={9} h={4} c={wood} />
      <Box x={w - 78} y={40} z={24} w={10} d={5} h={7} c={dark} />
      <Box x={-63} y={-27} z={62} w={w + 6} d={66} h={6} c={green} />
      <Box x={-58} y={-22} z={68} w={w - 4} d={55} h={3} c={cream} />
      {Array.from({ length: 12 }, (_, i) => (
        <Box
          key={i}
          x={-63 + (i * (w + 6)) / 12}
          y={37}
          z={52}
          w={(w + 6) / 12}
          d={16}
          h={7}
          c={i % 2 === 0 ? red : cream}
        />
      ))}
      <Box x={-48} y={11} z={70} w={w - 24} d={5} h={16} c={green} />
      <text
        transform={`translate(${project([-43, 17, 74]).join(' ')}) skewY(18.8)`}
        fill="#fff4d9"
        fontSize="10"
        letterSpacing="1.6"
        fontWeight="900"
      >
        {level === 1 ? 'ПРОДУКТЫ' : 'СУПЕРМАРКЕТ'}
      </text>
      <Box x={w - 59} y={-15} z={7} w={2} d={18} h={45} c={wood} />
      <Box x={w - 45} y={18} w={17} d={16} h={13} c={wood} />
      <Box x={w - 44} y={19} z={13} w={13} d={12} h={10} c={wood} />
    </g>
  )
}
export function Scene({
  level = 1,
  network = false,
  delivery = false,
  customer = true,
  stock = 0,
}: {
  level?: number
  network?: boolean
  delivery?: boolean
  customer?: boolean
  stock?: number
}) {
  return (
    <svg
      className="scene-art"
      viewBox="0 0 620 260"
      role="img"
      aria-label={
        network
          ? 'Игровая сцена торговой сети'
          : level === 1
            ? 'Игровая сцена ларька у сквера'
            : 'Игровая сцена магазина у сквера'
      }
    >
      <defs>
        <pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".9" fill="#87a78f" opacity=".32" />
        </pattern>
      </defs>
      <rect width="620" height="260" fill="#e2eee3" />
      <rect width="620" height="260" fill="url(#dots)" />
      <g transform="translate(0 23)">
        <ellipse
          cx="318"
          cy="152"
          rx="195"
          ry="47"
          fill="#a7bbaa"
          opacity=".27"
        />
        <Box
          x={-124}
          y={-69}
          w={256}
          d={160}
          h={5}
          z={-7}
          c={['#c5d4bc', '#aebfa9', '#a2b9a1']}
        />
        <Box
          x={-119}
          y={-65}
          w={245}
          d={148}
          h={2}
          z={-2}
          c={['#e3dfcb', '#c8c7b6', '#c1c3b0']}
        />
        {Array.from({ length: 16 }, (_, i) => (
          <path
            key={i}
            d={`M${project([-118 + i * 15, -65, 0]).join(' ')}L${project([-118 + i * 15, 83, 0]).join(' ')}`}
            stroke="#d0cfbd"
            strokeWidth=".8"
          />
        ))}
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d={`M${project([-118, -65 + i * 15, 0]).join(' ')}L${project([126, -65 + i * 15, 0]).join(' ')}`}
            stroke="#d0cfbd"
            strokeWidth=".8"
          />
        ))}
        <Box
          x={-122}
          y={-65}
          w={247}
          d={16}
          h={3}
          c={['#aac594', '#8faa86', '#86a57f']}
        />
        <Tree x={-103} y={-48} scale={0.74} />
        <Tree x={80} y={-51} scale={0.92} />
        {network && (
          <g transform="translate(278 24) scale(.63)">
            <Box x={-76} y={-35} w={190} d={103} z={-4} h={4} c={['#d1d7c5','#a3b8a5','#93aa98']}/>
            <Stall level={2} stock={0} />
          </g>
        )}
        <Stall level={level} stock={stock} />
        <Tree x={-104} y={65} scale={0.77} />
        <Box x={-83} y={53} w={23} d={10} h={6} c={wood} />
        <Box x={-83} y={52} z={5} w={23} d={3} h={6} c={wood} />
        {delivery && <g className="delivery">
          <Box x={85} y={-19} z={5} w={29} d={17} h={18} c={cream}/>
          <Box x={114} y={-19} z={5} w={13} d={17} h={13} c={green}/>
          <Box x={116} y={-2} z={11} w={8} d={1} h={5} c={dark}/>
          {[91,119].map(x=>{const [cx,cy]=project([x,0,4]);return <ellipse key={x} cx={cx} cy={cy} rx={4} ry={5} fill="#394c49"/>})}
        </g>}
        {customer && <g className="arrival"><Person x={10} y={72} color="#d77b59" /></g>}
        <Person x={100} y={53} color="#637b9b" />
        <Box x={75} y={76} w={8} d={7} h={17} c={green} />
        <g transform="translate(420 165)">
          <path
            d="M0 0v-55l-9-4"
            stroke="#55675e"
            strokeWidth="3"
            fill="none"
          />
          <path d="M-18-59l8-3 7 4-8 3z" fill="#54695b" />
          <path d="M-15-58l6 2 4-1-2 6-6-1z" fill="#ffe5a6" />
        </g>
      </g>
    </svg>
  )
}

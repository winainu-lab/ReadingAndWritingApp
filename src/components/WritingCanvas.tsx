import { Download, Eraser, Eye, EyeOff, RotateCcw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

interface WritingCanvasProps {
  word: string
  wordKey: string
}

const PEN_COLORS = [
  { label: 'ดำ', value: '#1e293b' },
  { label: 'เขียวอมฟ้า', value: '#0f766e' },
  { label: 'น้ำตาลทอง', value: '#b45309' },
  { label: 'แดง', value: '#dc2626' },
]

const PEN_SIZES = [
  { label: 'เล็ก', value: 5 },
  { label: 'กลาง', value: 9 },
  { label: 'ใหญ่', value: 15 },
]

export function WritingCanvas({ word, wordKey }: WritingCanvasProps) {
  const boardRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const historyRef = useRef<ImageData[]>([])
  const drawingRef = useRef(false)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)

  const [color, setColor] = useState(PEN_COLORS[0].value)
  const [penSize, setPenSize] = useState(PEN_SIZES[1].value)
  const [isEraser, setIsEraser] = useState(false)
  const [showTrace, setShowTrace] = useState(true)
  const [showLines, setShowLines] = useState(true)
  const [hasStrokes, setHasStrokes] = useState(false)
  const [boardSize, setBoardSize] = useState({ width: 640, height: 280 })

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    historyRef.current = []
    setHasStrokes(false)
  }, [])

  // Keep canvas and guide typography proportional on every device & resize
  useEffect(() => {
    const board = boardRef.current
    const canvas = canvasRef.current
    if (!board || !canvas) return

    const syncSize = () => {
      const rect = board.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      setBoardSize({ width: rect.width, height: rect.height })
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const nextW = Math.max(300, Math.round(rect.width * dpr))
      const nextH = Math.max(200, Math.round(rect.height * dpr))
      if (canvas.width !== nextW || canvas.height !== nextH) {
        const prev = canvas.width > 0 && canvas.height > 0 ? canvas.toDataURL() : null
        canvas.width = nextW
        canvas.height = nextH
        if (prev && historyRef.current.length > 0) {
          const img = new Image()
          img.onload = () => canvas.getContext('2d')?.drawImage(img, 0, 0, nextW, nextH)
          img.src = prev
        }
      }
    }

    syncSize()
    const observer = new ResizeObserver(syncSize)
    observer.observe(board)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    clearCanvas()
  }, [wordKey, clearCanvas])

  const getPoint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    }
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    event.currentTarget.setPointerCapture(event.pointerId)
    historyRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height))
    if (historyRef.current.length > 25) historyRef.current.shift()

    const point = getPoint(event)
    drawingRef.current = true
    lastPointRef.current = point

    const dpr = canvas.width / canvas.getBoundingClientRect().width
    ctx.save()
    ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over'
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(point.x, point.y, ((isEraser ? penSize * 2.2 : penSize) * dpr) / 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    setHasStrokes(true)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPointRef.current) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const point = getPoint(event)
    const dpr = canvas.width / canvas.getBoundingClientRect().width
    ctx.save()
    ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over'
    ctx.strokeStyle = color
    ctx.lineWidth = (isEraser ? penSize * 2.2 : penSize) * dpr
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y)
    ctx.lineTo(point.x, point.y)
    ctx.stroke()
    ctx.restore()
    lastPointRef.current = point
  }

  const handlePointerUp = () => {
    drawingRef.current = false
    lastPointRef.current = null
  }

  const undo = () => {
    const canvas = canvasRef.current
    if (!canvas || !historyRef.current.length) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const prev = historyRef.current.pop()
    if (prev) ctx.putImageData(prev, 0, 0)
    setHasStrokes(historyRef.current.length > 0)
  }

  const downloadImage = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const out = document.createElement('canvas')
    out.width = canvas.width
    out.height = canvas.height
    const ctx = out.getContext('2d')
    if (!ctx) return

    ctx.fillStyle = '#fffdf7'
    ctx.fillRect(0, 0, out.width, out.height)
    if (showTrace) {
      ctx.fillStyle = 'rgba(176, 122, 20, 0.2)'
      const fontSize = Math.min(out.height * 0.48, (out.width * 0.8) / Math.max(2, word.length * 0.65))
      ctx.font = `700 ${fontSize}px Sarabun, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(word, out.width / 2, out.height / 2)
    }
    ctx.drawImage(canvas, 0, 0)

    const link = document.createElement('a')
    link.download = `ฝึกเขียน-${word}.png`
    link.href = out.toDataURL('image/png')
    link.click()
  }

  // Compute font size proportionally to board dimensions and word length
  const effectiveChars = Math.max(2.4, [...word].filter((ch) => !/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(ch)).length)
  const guideFontSize = Math.round(
    Math.max(38, Math.min(boardSize.height * 0.52, (boardSize.width * 0.78) / (effectiveChars * 0.62))),
  )

  return (
    <div className="writing-pad">
      <div className="writing-pad__toolbar">
        <div className="writing-pad__group" aria-label="สีปากกา">
          {PEN_COLORS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`writing-color ${!isEraser && color === item.value ? 'active' : ''}`}
              style={{ backgroundColor: item.value }}
              aria-label={`สี${item.label}`}
              title={`สี${item.label}`}
              onClick={() => { setColor(item.value); setIsEraser(false) }}
            />
          ))}
        </div>
        <div className="writing-pad__group" aria-label="ขนาดเส้น">
          {PEN_SIZES.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`writing-tool ${penSize === item.value ? 'active' : ''}`}
              onClick={() => setPenSize(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="writing-pad__group">
          <button
            type="button"
            className={`writing-tool ${isEraser ? 'active' : ''}`}
            onClick={() => setIsEraser((v) => !v)}
          >
            <Eraser size={15} /> ยางลบ
          </button>
          <button type="button" className="writing-tool" onClick={undo} disabled={!hasStrokes}>
            <RotateCcw size={15} /> ย้อนกลับ
          </button>
          <button type="button" className="writing-tool" onClick={clearCanvas} disabled={!hasStrokes}>
            <Trash2 size={15} /> ล้าง
          </button>
        </div>
        <div className="writing-pad__group">
          <button
            type="button"
            className={`writing-tool ${showTrace ? 'active' : ''}`}
            onClick={() => setShowTrace((v) => !v)}
          >
            {showTrace ? <Eye size={15} /> : <EyeOff size={15} />} รอยประ
          </button>
          <button
            type="button"
            className={`writing-tool ${showLines ? 'active' : ''}`}
            onClick={() => setShowLines((v) => !v)}
          >
            เส้นบรรทัด
          </button>
          <button type="button" className="writing-tool" onClick={downloadImage} disabled={!hasStrokes} title="บันทึกรูปลงเครื่อง">
            <Download size={15} /> บันทึก
          </button>
        </div>
      </div>

      <div ref={boardRef} className="writing-pad__board">
        <div className="writing-pad__guide" style={{ fontSize: `${guideFontSize}px` }} aria-hidden="true">
          {showLines && (
            <div className="writing-pad__lines">
              <span className="writing-line writing-line--top" />
              <span className="writing-line writing-line--cap" />
              <span className="writing-line writing-line--base" />
              <span className="writing-line writing-line--bottom" />
            </div>
          )}
          {showTrace && (
            <div className="writing-pad__trace" lang="th">
              {word}
            </div>
          )}
        </div>
        <canvas
          ref={canvasRef}
          className="writing-pad__canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
      </div>
    </div>
  )
}

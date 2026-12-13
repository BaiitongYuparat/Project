import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'

import ImageSearchModal from './ImageSearchModal'

// ---------- กล้องจำลอง (jsdom ไม่มีกล้องจริง) ----------
const makeStream = (facingMode?: string) => {
  const track = { stop: vi.fn(), getSettings: () => ({ facingMode }) }
  return {
    track,
    stream: { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream,
  }
}

let getUserMedia: ReturnType<typeof vi.fn>
let enumerateDevices: ReturnType<typeof vi.fn>

const setCameraSupport = (supported: boolean, touch = false) => {
  Object.defineProperty(window, 'isSecureContext', { value: supported, configurable: true })
  Object.defineProperty(navigator, 'mediaDevices', {
    value: supported ? { getUserMedia, enumerateDevices } : undefined,
    configurable: true,
  })
  window.matchMedia = vi.fn().mockReturnValue({ matches: touch }) as unknown as typeof window.matchMedia
}

const renderModal = (props: Partial<Parameters<typeof ImageSearchModal>[0]> = {}) => {
  const onSelect = vi.fn()
  const onClose = vi.fn()
  const utils = render(<ImageSearchModal open onClose={onClose} onSelect={onSelect} {...props} />)
  return { ...utils, onSelect, onClose }
}

const openCamera = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'เปิดกล้อง' }))
}

beforeEach(() => {
  getUserMedia = vi.fn()
  enumerateDevices = vi.fn().mockResolvedValue([{ kind: 'videoinput' }])
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
  setCameraSupport(true)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ค้นหาด้วยรูป — ปุ่มเปิดกล้อง', () => {
  it('เบราว์เซอร์ไม่รองรับ / ไม่ใช่ https บนคอม → ซ่อนปุ่มเปิดกล้อง', () => {
    setCameraSupport(false, false)
    renderModal()
    expect(screen.queryByRole('button', { name: 'เปิดกล้อง' })).toBeNull()
    expect(screen.getByText('อัปโหลดรูป')).toBeTruthy()
  })

  it('มือถือที่ใช้ภาพสดไม่ได้ → ปุ่มยังอยู่ และเปิดแอปกล้องของระบบ (input capture)', () => {
    setCameraSupport(false, true)
    const { container } = renderModal()
    const captureInput = container.querySelector('input[capture]') as HTMLInputElement
    const clickSpy = vi.spyOn(captureInput, 'click')
    fireEvent.click(screen.getByRole('button', { name: 'เปิดกล้อง' }))
    expect(clickSpy).toHaveBeenCalled()
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('กดเปิดกล้อง → ไม่เปิดหน้าต่างเลือกไฟล์ซ้อน และขอกล้องหลังเป็นค่าเริ่มต้น', async () => {
    const { stream } = makeStream('environment')
    getUserMedia.mockResolvedValue(stream)
    const { container } = renderModal()
    const fileInput = container.querySelector('input[multiple]') as HTMLInputElement
    const fileClick = vi.spyOn(fileInput, 'click')

    await openCamera()
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled())
    expect(fileClick).not.toHaveBeenCalled()
    expect(getUserMedia.mock.calls[0][0].video.facingMode).toEqual({ ideal: 'environment' })
    expect(getUserMedia.mock.calls[0][0].audio).toBe(false)
  })
})

describe('ค้นหาด้วยรูป — ปิดสตรีมกล้องทุกทางออก', () => {
  it('กดย้อนกลับ → ปิดสตรีม และกลับหน้าอัปโหลด', async () => {
    const { stream, track } = makeStream('environment')
    getUserMedia.mockResolvedValue(stream)
    renderModal()
    await openCamera()
    await screen.findByRole('button', { name: 'ถ่ายรูป' })
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled())
    await act(async () => {})

    fireEvent.click(screen.getByRole('button', { name: 'กลับไปอัปโหลดรูป' }))
    expect(track.stop).toHaveBeenCalled()
    expect(screen.getByText('ค้นหาด้วยรูป')).toBeTruthy()
  })

  it('ปิดกล่อง (open = false) → ปิดสตรีมทันที', async () => {
    const { stream, track } = makeStream('environment')
    getUserMedia.mockResolvedValue(stream)
    const { rerender, onSelect, onClose } = renderModal()
    await openCamera()
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled())
    await act(async () => {})

    rerender(<ImageSearchModal open={false} onClose={onClose} onSelect={onSelect} />)
    expect(track.stop).toHaveBeenCalled()
  })

  it('สตรีมมาถึงหลังปิดกล่องไปแล้ว → ปิดสตรีมนั้นทิ้ง ไฟกล้องไม่ค้าง', async () => {
    const { stream, track } = makeStream('environment')
    let resolve!: (s: MediaStream) => void
    getUserMedia.mockReturnValue(new Promise<MediaStream>((r) => (resolve = r)))
    const { onClose, onSelect, rerender } = renderModal()
    await openCamera()
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled())

    rerender(<ImageSearchModal open={false} onClose={onClose} onSelect={onSelect} />)
    await act(async () => resolve(stream))
    expect(track.stop).toHaveBeenCalled()
  })
})

describe('ค้นหาด้วยรูป — ข้อผิดพลาดของกล้อง (แสดงในกล่อง ไม่ใช้ alert)', () => {
  const failWith = async (name: string) => {
    getUserMedia.mockRejectedValue(new DOMException('x', name))
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined)
    renderModal()
    await openCamera()
    return alertSpy
  }

  it('ผู้ใช้ปฏิเสธสิทธิ์ → บอกวิธีเปิดสิทธิ์ + ปุ่มอัปโหลดรูปแทน', async () => {
    const alertSpy = await failWith('NotAllowedError')
    expect(await screen.findByText('ไม่ได้รับอนุญาตให้ใช้กล้อง')).toBeTruthy()
    expect(screen.getByText(/ไอคอนด้านซ้ายของแถบที่อยู่เว็บ/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'อัปโหลดรูปแทน' })).toBeTruthy()
    expect(alertSpy).not.toHaveBeenCalled()
  })

  it('ไม่มีกล้อง → ไม่พบกล้องบนอุปกรณ์นี้', async () => {
    await failWith('NotFoundError')
    expect(await screen.findByText('ไม่พบกล้องบนอุปกรณ์นี้')).toBeTruthy()
  })

  it('กล้องถูกแอปอื่นใช้อยู่ → กล้องกำลังถูกใช้งานโดยแอปอื่น', async () => {
    await failWith('NotReadableError')
    expect(await screen.findByText('กล้องกำลังถูกใช้งานโดยแอปอื่น')).toBeTruthy()
  })
})

describe('ค้นหาด้วยรูป — สลับกล้อง', () => {
  it('มีกล้องตัวเดียว → ซ่อนปุ่มสลับกล้อง', async () => {
    getUserMedia.mockResolvedValue(makeStream('user').stream)
    renderModal()
    await openCamera()
    await screen.findByRole('button', { name: 'ถ่ายรูป' })
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'สลับกล้องหน้าหลัง' })).toBeNull()
  })

  it('สลับไม่สำเร็จ → ปิดตัวเดิมก่อนขอใหม่ แล้วกลับไปใช้กล้องเดิมพร้อมแจ้ง', async () => {
    enumerateDevices.mockResolvedValue([{ kind: 'videoinput' }, { kind: 'videoinput' }])
    const first = makeStream('environment')
    const restored = makeStream('environment')
    getUserMedia
      .mockResolvedValueOnce(first.stream)
      .mockRejectedValueOnce(new DOMException('x', 'OverconstrainedError'))
      .mockResolvedValueOnce(restored.stream)
    renderModal()
    await openCamera()
    const switchButton = await screen.findByRole('button', { name: 'สลับกล้องหน้าหลัง' })

    await act(async () => {
      fireEvent.click(switchButton)
    })
    expect(first.track.stop).toHaveBeenCalled()
    expect(getUserMedia.mock.calls[1][0].video.facingMode).toEqual({ exact: 'user' })
    expect(await screen.findByText('สลับกล้องไม่สำเร็จ กำลังใช้กล้องเดิม')).toBeTruthy()
    expect(getUserMedia).toHaveBeenCalledTimes(3)
  })
})

describe('ค้นหาด้วยรูป — ถ่ายรูปแล้วส่งเข้าฟังก์ชันอัปโหลดตัวเดียวกัน', () => {
  it('ชัตเตอร์ → ภาพนิ่ง + ถ่ายใหม่ / ใช้รูปนี้ → ได้ไฟล์ JPEG ผ่าน onSelect', async () => {
    getUserMedia.mockResolvedValue(makeStream('environment').stream)
    // ขนาดเฟรมจากกล้อง 4000x3000 → ต้องย่อเหลือด้านยาว 2000
    vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(4000)
    vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(3000)
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((cb) => cb(new Blob(['x'], { type: 'image/jpeg' })))

    const { onSelect } = renderModal()
    await openCamera()
    const shutter = await screen.findByRole('button', { name: 'ถ่ายรูป' })
    await waitFor(() => expect((shutter as HTMLButtonElement).disabled).toBe(false))

    fireEvent.click(shutter)
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2000, 1500)
    expect(screen.getByRole('button', { name: 'ถ่ายใหม่' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'ใช้รูปนี้' }))
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.9)
    const files = onSelect.mock.calls[0][0] as File[]
    expect(files).toHaveLength(1)
    expect(files[0].type).toBe('image/jpeg')
  })
})

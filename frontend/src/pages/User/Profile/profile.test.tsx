import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import BodyPage from './BodyPage'
import UploadBodyImg from './UploadBodyImg'
import DeleteAccount from '../../../components/profile/DeleteAccount'
import api from '../../../services/api'
import { setBody } from '../../../store/bodySlice'
import { saveSession } from '../../../store/tryonSlice'
import { currentLocation, renderPage, testUser } from '../../../test/utils'

let mock: MockAdapter
const body = { id: 'b1', height: 165, weight: 50, chest: 34, waist: 26, hips: null }

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  URL.createObjectURL = vi.fn(() => 'blob:test')
  mock = new MockAdapter(api)
  mock.onGet('/favorites/ids').reply(200, { ids: [] })
  mock.onGet('/userconsent').reply(200, [{ type: 'body_data', granted: true }, { type: 'photo_analysis', granted: true }])
})
afterEach(() => mock.restore())

describe('BodyPage', () => {
  it('แสดงสัดส่วนล่าสุด (ช่องว่างเป็น —) แล้วแก้ไขและบันทึกพร้อมเพศ', async () => {
    mock.onGet('/user/me').reply(200, { ...testUser, gender: 'FEMALE' })
    mock.onGet('/body/latest').reply(200, body)
    mock.onPut('/user').reply(200, testUser)
    mock.onPut('/body').reply(200, { ...body, height: 170 })
    renderPage(<BodyPage />, { user: testUser })
    expect(await screen.findByText('165 ซม.')).toBeInTheDocument()
    expect(screen.getByText('รอบสะโพก', { selector: 'dt' }).nextElementSibling).toHaveTextContent('—')

    await userEvent.click(screen.getByRole('button', { name: 'แก้ไขข้อมูล' }))
    const height = screen.getByDisplayValue('165')
    await userEvent.clear(height)
    await userEvent.type(height, '170')
    await userEvent.click(screen.getByRole('button', { name: /บันทึก/ }))
    expect(await screen.findByText('170 ซม.')).toBeInTheDocument()
    const puts = Object.fromEntries(mock.history.put.map((r) => [r.url, JSON.parse(r.data)]))
    expect(puts['/user']).toEqual({ gender: 'FEMALE' })
    expect(puts['/body']).toMatchObject({ height: 170, weight: 50 })
  })

  it('ยังไม่มีข้อมูล → เปิดฟอร์มให้เลย', async () => {
    mock.onGet('/user/me').reply(200, { ...testUser, gender: null })
    mock.onGet('/body/latest').reply(404)
    renderPage(<BodyPage />, { user: testUser })
    expect(await screen.findByRole('heading', { name: 'เพิ่มข้อมูลร่างกาย' })).toBeInTheDocument()
  })

  it('ยังไม่เลือกเพศ → ไม่บันทึก', async () => {
    mock.onGet('/user/me').reply(200, { ...testUser, gender: null })
    mock.onGet('/body/latest').reply(200, body)
    renderPage(<BodyPage />, { user: testUser })
    await userEvent.click(await screen.findByRole('button', { name: 'แก้ไขข้อมูล' }))
    await userEvent.click(screen.getByRole('button', { name: /บันทึก/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('กรุณาเลือกเพศ')
    expect(mock.history.put).toHaveLength(0)
  })
})

describe('UploadBodyImg', () => {
  const file = new File(['x'], 'me.png', { type: 'image/png' })
  const saved = ['front', 'back', 'left', 'right'].map((angle) => ({ angle, s3: `https://img.test/${angle}.png` }))
  const open = (user = testUser as typeof testUser | null) =>
    renderPage(<UploadBodyImg />, { user, setup: (s) => s.dispatch(setBody(body)) })
  const inputs = (container: HTMLElement) => container.querySelectorAll<HTMLInputElement>('input[type=file]')
  const save = () => screen.getByRole('button', { name: /บันทึกรูปภาพ/ })

  it('เปลี่ยนรูปมุมเดียว → ตรวจผ่านแล้วบันทึกเฉพาะมุมนั้น', async () => {
    mock.onGet('/images/body/b1').reply(200, { data: saved })
    mock.onPost('/images/verify/front').reply(200, { tempKey: 'tmp-1' })
    mock.onPost('/images/body').reply(200)
    const { container } = open()
    await screen.findByRole('img', { name: 'หน้า' })
    expect(save()).toBeDisabled()
    await userEvent.upload(inputs(container)[0], file)
    expect(await screen.findByText('✓ ผ่าน')).toBeInTheDocument()
    await userEvent.click(save())
    expect(await screen.findByText(/อัพโหลดรูปสำเร็จแล้ว/)).toBeInTheDocument()
    expect(JSON.parse(mock.history.post.at(-1)!.data)).toEqual({ body_id: 'b1', tempKeys: { front: 'tmp-1' } })
  })

  it('AI ตรวจไม่ผ่าน → แสดงเหตุผลของมุมนั้น และบันทึกไม่ได้', async () => {
    mock.onGet('/images/body/b1').reply(200, { data: saved })
    mock.onPost('/images/verify/back').reply(422, { reason: 'เห็นไม่เต็มตัว' })
    const { container } = open()
    await userEvent.upload(inputs(container)[1], file)
    expect(await screen.findByText('เห็นไม่เต็มตัว')).toBeInTheDocument()
    expect(save()).toBeDisabled()
  })

  it('อัปโหลดไม่ครบ 4 มุม → บอกมุมที่ขาด ไม่บันทึก', async () => {
    mock.onGet('/images/body/b1').reply(200, { data: [] })
    mock.onPost('/images/verify/front').reply(200, { tempKey: 'tmp-1' })
    const { container } = open()
    await userEvent.upload(inputs(container)[0], file)
    await screen.findByText('✓ ผ่าน')
    await userEvent.click(save())
    expect(screen.getAllByText('กรุณาอัพโหลดรูปมุมนี้')).toHaveLength(3)
    expect(mock.history.post).toHaveLength(1)
  })

  it('ยังไม่ login → เด้ง login ไม่อัปโหลด', async () => {
    mock.onGet('/images/body/b1').reply(200, { data: [] })
    const { container, store } = open(null)
    await userEvent.upload(inputs(container)[0], file)
    expect(store.getState().ui.isLoginOpen).toBe(true)
    expect(mock.history.post).toHaveLength(0)
  })
})

describe('DeleteAccount', () => {
  const session = {
    userId: testUser.id, mode: null, subjectKey: null, angle: 'front' as const, selectedIds: [], colorSelection: {}, result: null, pendingJob: null,
  }
  const openDialog = async () => {
    const view = renderPage(<DeleteAccount />, { user: testUser, path: '/profile', setup: (s) => s.dispatch(saveSession(session)) })
    await userEvent.click(screen.getByRole('button', { name: /ลบบัญชี/ }))
    return view
  }
  const confirm = () => screen.getByRole('button', { name: 'ลบบัญชีถาวร' })

  it('ต้องพิมพ์ยืนยันก่อน → ลบแล้ว logout ล้างข้อมูล และกลับหน้าหลัก', async () => {
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    mock.onDelete('/user').reply(200)
    const { store } = await openDialog()
    expect(confirm()).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox'), 'ลบบัญชี')
    await userEvent.click(confirm())
    await waitFor(() => expect(store.getState().user.user).toBeNull())
    expect(store.getState().tryon.session).toBeNull()
    expect(currentLocation().pathname).toBe('/')
  })

  it('ลบไม่สำเร็จ → ยังอยู่ในระบบและแจ้งข้อผิดพลาด', async () => {
    mock.onDelete('/user').reply(500)
    const { store } = await openDialog()
    await userEvent.type(screen.getByRole('textbox'), 'ลบบัญชี')
    await userEvent.click(confirm())
    expect(await screen.findByText(/ลบบัญชีไม่สำเร็จ/)).toBeInTheDocument()
    expect(store.getState().user.user).not.toBeNull()
  })

  it('ยกเลิกแล้วเปิดใหม่ → ช่องยืนยันว่าง', async () => {
    await openDialog()
    await userEvent.type(screen.getByRole('textbox'), 'ลบบัญชี')
    await userEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }))
    await userEvent.click(screen.getByRole('button', { name: /ลบบัญชี/ }))
    expect(screen.getByRole('textbox')).toHaveValue('')
  })
})

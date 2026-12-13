import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import BodyModal from './BodyModal'
import ConsentModal from './ConsentModal'
import { CONSENT_ITEMS } from './consentItems'
import BodyPage from '../pages/User/Profile/BodyPage'
import PrivacyPage from '../pages/User/Profile/PrivacyPage'
import UploadBodyImg from '../pages/User/Profile/UploadBodyImg'
import api from '../services/api'
import { startTryOn } from '../services/tryonService'
import { setBody } from '../store/bodySlice'
import { firstThen, renderPage, testUser } from '../test/utils'

let mock: MockAdapter
const body = { id: 'b1', height: 165, weight: 50, chest: 34, waist: 26, hips: 36 }
const tryOnInput = { view: 'front' as const, source: { type: 'body' as const }, items: [{ product_id: 'p1' }] }
const required = [403, { code: 'CONSENT_REQUIRED', consent_type: 'photo_analysis', message: 'กรุณายินยอมก่อน' }] as [number, unknown]
const posts = (url: string) => mock.history.post.filter((r) => r.url === url)
const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  URL.createObjectURL = vi.fn(() => 'blob:test')
  mock = new MockAdapter(api)
  mock.onGet('/favorites/ids').reply(200, { ids: [] })
  mock.onPost('/userconsent').reply(201, [])
})
afterEach(() => mock.restore())

it('ข้อความขอความยินยอมบอกผู้รับข้อมูลครบ', () => {
  const desc = (type: string) => CONSENT_ITEMS.find((item) => item.type === type)?.desc
  for (const name of ['Google Gemini', 'Black Forest Labs', 'fal.ai']) expect(desc('photo_analysis')).toContain(name)
  expect(desc('body_data')).toContain('Google Gemini')
})

describe('API ตอบ CONSENT_REQUIRED', () => {
  it('ยินยอม → บันทึกแล้วทำคำขอเดิมต่อ', async () => {
    mock.onPost('/tryon').reply(firstThen(required, [202, { id: 't1', status: 'PENDING' }]))
    renderPage(<ConsentModal />, { user: testUser })
    const job = startTryOn(tryOnInput)
    await click('ยินยอมและทำต่อ')
    await expect(job).resolves.toEqual({ id: 't1', status: 'PENDING' })
    expect(JSON.parse(posts('/userconsent')[0].data)).toEqual({ consents: [{ type: 'photo_analysis', granted: true }] })
    expect(posts('/tryon').map((r) => JSON.parse(r.data))).toEqual([tryOnInput, tryOnInput])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('ไม่ยินยอม → ไม่ส่งซ้ำ และได้ error เดิม', async () => {
    mock.onPost('/tryon').reply(...required)
    renderPage(<ConsentModal />, { user: testUser })
    const job = startTryOn(tryOnInput).catch((err) => err.response.data.message)
    await click('ไม่ยินยอม')
    expect(await job).toBe('กรุณายินยอมก่อน')
    expect(posts('/tryon')).toHaveLength(1)
    expect(posts('/userconsent')).toHaveLength(0)
  })

  it('บันทึกความยินยอมไม่สำเร็จ → popup ยังอยู่ ไม่ทำต่อ', async () => {
    mock.onPost('/userconsent').reply(500)
    mock.onPost('/tryon').reply(...required)
    renderPage(<ConsentModal />, { user: testUser })
    const job = startTryOn(tryOnInput).catch(() => 'rejected')
    await click('ยินยอมและทำต่อ')
    expect(await screen.findByRole('alert')).toHaveTextContent('ไม่สำเร็จ')
    expect(posts('/tryon')).toHaveLength(1)
    await click('ไม่ยินยอม')
    expect(await job).toBe('rejected')
  })
})

it('อัปโหลดรูป: ไม่ส่งไฟล์จนกว่าจะยินยอม', async () => {
  mock.onGet('/userconsent').reply(200, [{ type: 'photo_analysis', granted: false }])
  mock.onGet('/images/body/b1').reply(200, { data: [] })
  mock.onPost('/images/verify/front').reply(200, { tempKey: 'tmp-1' })
  const { container } = renderPage(<><UploadBodyImg /><ConsentModal /></>, { user: testUser, setup: (s) => s.dispatch(setBody(body)) })
  const input = container.querySelector<HTMLInputElement>('input[type=file]')!
  const file = new File(['x'], 'me.png', { type: 'image/png' })

  await userEvent.upload(input, file)
  await click('ไม่ยินยอม')
  expect(await screen.findByText(/ต้องยินยอมให้ใช้รูปภาพก่อน/)).toBeInTheDocument()
  expect(posts('/images/verify/front')).toHaveLength(0)

  await userEvent.upload(input, file)
  await click('ยินยอมและทำต่อ')
  expect(await screen.findByText('✓ ผ่าน')).toBeInTheDocument()
  expect(posts('/images/verify/front')).toHaveLength(1)
})

it('กรอกข้อมูลครั้งแรก: ต้องยินยอมข้อมูลสรีระก่อนบันทึก', async () => {
  mock.onPut('/user').reply(200, testUser)
  mock.onPost('/body').reply(201, body)
  renderPage(<BodyModal isOpen />, { user: testUser })
  await userEvent.click(screen.getByRole('radio', { name: 'ผู้หญิง' }))
  await userEvent.type(screen.getByPlaceholderText('เช่น 165'), '165')
  await userEvent.type(screen.getByPlaceholderText('เช่น 55'), '50')
  await click('บันทึกข้อมูล')
  expect(await screen.findByRole('alert')).toHaveTextContent('ยินยอม')
  expect(mock.history.post).toHaveLength(0)

  await userEvent.click(screen.getByRole('checkbox', { name: /ใช้ข้อมูลสรีระ/ }))
  await click('บันทึกข้อมูล')
  await waitFor(() => expect(mock.history.post.map((r) => r.url)).toEqual(['/userconsent', '/body']))
  expect(JSON.parse(posts('/userconsent')[0].data).consents).toEqual([
    { type: 'body_data', granted: true }, { type: 'photo_analysis', granted: false },
  ])
})

it('หน้าข้อมูลสัดส่วน: ถอนไว้แล้วกดบันทึก → popup ถามก่อนส่งข้อมูล', async () => {
  mock.onGet('/userconsent').reply(200, [{ type: 'body_data', granted: false }])
  mock.onGet('/user/me').reply(200, testUser)
  mock.onGet('/body/latest').reply(200, body)
  mock.onPut('/user').reply(200, testUser)
  mock.onPut('/body').reply(200, body)
  renderPage(<><BodyPage /><ConsentModal /></>, { user: testUser })
  await click('แก้ไขข้อมูล')
  expect(screen.queryByRole('checkbox')).toBeNull()
  await click('บันทึกข้อมูล')
  await click('ไม่ยินยอม')
  expect(await screen.findByRole('alert')).toHaveTextContent('ต้องยินยอม')
  expect(mock.history.put).toHaveLength(0)
  await click('บันทึกข้อมูล')
  await click('ยินยอมและทำต่อ')
  await waitFor(() => expect(mock.history.put.map((r) => r.url)).toEqual(['/user', '/body']))
})

describe('หน้าความเป็นส่วนตัว', () => {
  const photo = () => screen.getByRole('switch', { name: /ใช้รูปภาพ/ })
  const sentConsents = () => posts('/userconsent').map((r) => JSON.parse(r.data).consents)

  it('แสดงวันที่ยินยอม, ถอนต้องยืนยันก่อน, เปิดใหม่ได้ทันที', async () => {
    mock.onGet('/userconsent').reply(200, [{ type: 'photo_analysis', granted: true, granted_at: '2026-12-12T05:00:00Z' }])
    renderPage(<PrivacyPage />, { user: testUser })
    expect(await screen.findByText('ยินยอมเมื่อ 12 ธ.ค. 2569')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: /ใช้ข้อมูลสรีระ/ })).not.toBeChecked()

    await userEvent.click(photo())
    expect(screen.getByRole('dialog')).toHaveTextContent('ยังลองชุดบนโมเดลได้')
    await click('ยกเลิก')
    expect(photo()).toBeChecked()
    expect(sentConsents()).toEqual([])

    await userEvent.click(photo())
    await click('ถอนความยินยอม')
    await waitFor(() => expect(photo()).not.toBeChecked())
    await userEvent.click(photo())
    await waitFor(() => expect(photo()).toBeChecked())
    expect(sentConsents()).toEqual([
      [{ type: 'photo_analysis', granted: false }], [{ type: 'photo_analysis', granted: true }],
    ])
  })

  it('โหลดไม่สำเร็จ → กดสวิตช์ไม่ได้ แต่ลองใหม่ได้', async () => {
    mock.onGet('/userconsent').reply(firstThen([500], [200, []]))
    renderPage(<PrivacyPage />, { user: testUser })
    expect(await screen.findByRole('alert')).toHaveTextContent('โหลดความยินยอมไม่สำเร็จ')
    expect(photo()).toBeDisabled()
    await click('ลองใหม่')
    await waitFor(() => expect(photo()).toBeEnabled())
  })
})

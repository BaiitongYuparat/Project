import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import UserManagement from './usermanagement/UserManagement'
import Appeals from './appeals/Appeals'
import AiReports from './reports/AiReports'
import api from '../../services/api'
import { renderPage } from '../../test/utils'

const user = (id: string, over = {}) => ({ id, name: `คุณ ${id}`, email: `${id}@x.com`, gender: 'MALE', status: 'active', tryon_unlimited: false, daily_limit_override: null, ...over })

let mock: MockAdapter
let confirm: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  mock = new MockAdapter(api)
})
afterEach(() => mock.restore())

const table = () => within(screen.getByRole('table'))
const row = (text: string) => within(table().getByText(text).closest('tr')!)
const bodyOf = (list: { data?: string }[]) => JSON.parse(list[0].data!)

describe('UserManagement', () => {
  const open = async () => {
    mock.onGet('/admin/ai-config/tryon').reply(200, { limit_enabled: true, daily_limit: 3, max_pending: 2 })
    mock.onGet('/admin/users').reply(200, [
      user('a'), user('b', { gender: 'FEMALE', status: 'suspended', daily_limit_override: 9 }), user('c', { gender: null, tryon_unlimited: true }),
    ])
    renderPage(<UserManagement />)
    await screen.findByRole('table')
    await table().findByText('3/วัน (ค่ากลาง)')
  }

  it('แสดงโควตาตามชนิด ค้นหาและกรองเพศได้', async () => {
    await open()
    expect(row('คุณ b').getByText('9/วัน (กำหนดเอง)')).toBeInTheDocument()
    expect(row('คุณ c').getByText('Unlimited')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('กรองตามเพศ'), 'other')
    expect(table().getAllByText(/^คุณ /)).toHaveLength(1)
    await userEvent.type(screen.getByPlaceholderText('ค้นหาชื่อ หรืออีเมลผู้ใช้'), 'a@x.com')
    expect(screen.getByText('ไม่พบผู้ใช้ที่ตรงกับเงื่อนไข')).toBeInTheDocument()
  })

  it('ระงับ: ต้องยืนยัน แล้วกดซ้ำไม่ได้', async () => {
    await open()
    mock.onPut('/admin/users/a/status').reply(200, {})
    confirm.mockReturnValue(false)
    await userEvent.click(row('คุณ a').getByRole('button', { name: 'ระงับ' }))
    expect(mock.history.put).toHaveLength(0)
    confirm.mockReturnValue(true)
    await userEvent.click(row('คุณ a').getByRole('button', { name: 'ระงับ' }))
    await waitFor(() => expect(row('คุณ a').getByRole('button', { name: 'ระงับ' })).toBeDisabled())
    expect(bodyOf(mock.history.put)).toEqual({ status: 'suspended' })
  })

  it('ลบสำเร็จ → หายจากตาราง / ไม่สำเร็จ → ยังอยู่', async () => {
    await open()
    mock.onDelete('/admin/users/a').reply(200)
    mock.onDelete('/admin/users/b').reply(500)
    await userEvent.click(row('คุณ a').getByRole('button', { name: 'ลบ' }))
    await waitFor(() => expect(table().queryByText('คุณ a')).not.toBeInTheDocument())
    await userEvent.click(row('คุณ b').getByRole('button', { name: 'ลบ' }))
    await waitFor(() => expect(mock.history.delete).toHaveLength(2))
    expect(table().getByText('คุณ b')).toBeInTheDocument()
  })

  describe('ตั้งโควตา', () => {
    const openQuota = async (name: string) => {
      await open()
      await userEvent.click(row(name).getByRole('button', { name: 'โควตา' }))
      return within(screen.getByRole('dialog'))
    }

    it('กำหนดเอง: ค่านอกช่วงบันทึกไม่ได้ ค่าถูกต้องส่งเป็นตัวเลข', async () => {
      const modal = await openQuota('คุณ a')
      mock.onPatch('/admin/users/a/tryon-quota').reply(200, user('a', { daily_limit_override: 20 }))
      await userEvent.click(modal.getByLabelText(/ใช้ค่ากลาง/))
      const input = modal.getByRole('spinbutton')
      for (const bad of ['1001', '1.5', '-1']) {
        await userEvent.clear(input)
        await userEvent.type(input, bad)
        expect(modal.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
      }
      await userEvent.clear(input)
      await userEvent.type(input, '20')
      await userEvent.click(modal.getByRole('button', { name: 'บันทึก' }))
      expect(await table().findByText('20/วัน (กำหนดเอง)')).toBeInTheDocument()
      expect(bodyOf(mock.history.patch)).toEqual({ unlimited: false, daily_limit_override: 20 })
    })

    it('กลับไปใช้ค่ากลาง → ส่ง null / ไม่สำเร็จ → แสดงเหตุผล', async () => {
      const modal = await openQuota('คุณ b')
      mock.onPatch('/admin/users/b/tryon-quota').reply(400, { error: 'ค่าไม่ถูกต้อง' })
      await userEvent.click(modal.getByLabelText(/ใช้ค่ากลาง/))
      await userEvent.click(modal.getByRole('button', { name: 'บันทึก' }))
      expect(await modal.findByText('ค่าไม่ถูกต้อง')).toBeInTheDocument()
      expect(bodyOf(mock.history.patch)).toEqual({ unlimited: false, daily_limit_override: null })
    })
  })
})

describe('Appeals', () => {
  const appeal = { id: 'ap1', user_id: 'a', title: 'ขอปลดระงับ', message: 'ผมไม่ได้ทำ', status: 'PENDING', admin_note: null, decided_by: null, decided_at: null, created_at: '2026-01-01', updated_at: '', user: user('a', { status: 'suspended' }) }
  const open = async () => {
    mock.onGet('/admin/ai-reports?status=PENDING').reply(200, [{}, {}])
    mock.onGet('/admin/appeals').reply(200, [appeal])
    const view = renderPage(<Appeals />)
    await screen.findByRole('table')
    await userEvent.click(table().getByRole('button', { name: 'ดูรายละเอียด' }))
    return { ...view, modal: within(screen.getByRole('dialog')) }
  }

  it('ปฏิเสธต้องใส่เหตุผล แล้วส่งไปกับผลตัดสิน', async () => {
    const { modal } = await open()
    await userEvent.click(modal.getByRole('button', { name: /ปฏิเสธคำร้อง/ }))
    expect(modal.getByRole('alert')).toHaveTextContent('กรุณาระบุเหตุผลในการปฏิเสธ')
    expect(mock.history.post).toHaveLength(0)
    mock.onPost('/admin/appeals/ap1/decision').reply(200, { appeal: { ...appeal, status: 'REJECTED' } })
    await userEvent.type(modal.getByRole('textbox'), ' ผิดกฎ ')
    await userEvent.click(modal.getByRole('button', { name: /ปฏิเสธคำร้อง/ }))
    expect(await screen.findByText(/ปฏิเสธคำร้องเรียบร้อย/)).toBeInTheDocument()
    expect(bodyOf(mock.history.post)).toEqual({ decision: 'REJECTED', admin_note: 'ผิดกฎ' })
  })

  it('อนุมัติ → ปลดระงับ ย้ายไปแท็บอนุมัติแล้ว และรีเฟรชตัวเลขในแถบข้าง', async () => {
    const { modal, store } = await open()
    mock.onPost('/admin/appeals/ap1/decision').reply(200, { appeal: { ...appeal, status: 'APPROVED', user: user('a') } })
    await userEvent.click(modal.getByRole('button', { name: /อนุมัติและปลดระงับ/ }))
    expect(await table().findByText('บัญชีปกติ')).toBeInTheDocument()
    await waitFor(() => expect(store.getState().pendingRequests.pendingReports).toBe(2))
  })

  it('บันทึกไม่สำเร็จ → แสดงเหตุผล คำร้องยังรอพิจารณา', async () => {
    const { modal } = await open()
    mock.onPost('/admin/appeals/ap1/decision').reply(409, { error: 'ตัดสินไปแล้ว' })
    await userEvent.click(modal.getByRole('button', { name: /อนุมัติและปลดระงับ/ }))
    expect(await modal.findByRole('alert')).toHaveTextContent('ตัดสินไปแล้ว')
  })
})

describe('AiReports', () => {
  const report = { id: 'r1', user_id: 'a', category: 'TRY_ON', title: '', message: 'แขนหาย', page_url: null, try_on_log_id: 't1', try_on_image_url: 'https://img.test/t1', status: 'PENDING', admin_note: null, handled_by: null, handled_at: null, created_at: '2026-01-01', updated_at: '', user: user('a') }
  const open = async () => {
    mock.onGet(/status=PENDING/).reply(200, [])
    mock.onGet('/admin/ai-reports').reply(200, [report])
    renderPage(<AiReports />)
    await screen.findByRole('table')
    await userEvent.click(table().getByRole('button', { name: 'ดูรายละเอียด' }))
    return within(screen.getByRole('dialog'))
  }

  it('ยอมรับ: เตือนเรื่องคืนเครดิตก่อน แล้วส่งสถานะพร้อมบันทึก', async () => {
    const modal = await open()
    expect(modal.getByAltText('ภาพที่ผู้ใช้รายงาน')).toHaveAttribute('src', 'https://img.test/t1')
    confirm.mockReturnValue(false)
    await userEvent.click(modal.getByRole('button', { name: /ยอมรับ/ }))
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/คืนเครดิต 1 เครดิต/))
    expect(mock.history.put).toHaveLength(0)

    confirm.mockReturnValue(true)
    mock.onPut('/admin/ai-reports/r1/status').reply(200, { report: { ...report, status: 'APPROVED', admin_note: 'จริง' } })
    await userEvent.type(modal.getByRole('textbox'), 'จริง')
    await userEvent.click(modal.getByRole('button', { name: /ยอมรับ/ }))
    expect(await screen.findByText('อนุมัติแล้ว — คืน 1 เครดิตให้ผู้ใช้เรียบร้อย')).toBeInTheDocument()
    expect(bodyOf(mock.history.put)).toEqual({ status: 'APPROVED', admin_note: 'จริง' })
  })

  it('ปฏิเสธไม่สำเร็จ → แสดงเหตุผล', async () => {
    const modal = await open()
    mock.onPut('/admin/ai-reports/r1/status').reply(500, { message: 'ล่ม' })
    await userEvent.click(modal.getByRole('button', { name: /ปฏิเสธ/ }))
    expect(await modal.findByRole('alert')).toHaveTextContent('ล่ม')
  })
})

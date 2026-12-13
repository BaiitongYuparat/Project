// Modal ยื่นคำร้องปลดระงับ และแจ้งภาพ AI ผิดพลาด
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import SuspendedAppealModal from './SuspendedAppealModal'
import AIReportModal from './AIReportModal'
import api from '../services/api'
import { openAiReport } from '../store/uiSlice'
import { renderWithProviders, testUser } from '../test/utils'

let mock: MockAdapter
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mock = new MockAdapter(api)
})
afterEach(() => mock.restore())

describe('SuspendedAppealModal', () => {
  const appeal = (status: string, admin_note: string | null = null) => ({
    id: 'a1', status, admin_note, created_at: '2026-01-01T00:00:00Z', decided_at: null,
  })
  const fillForm = async () => {
    await userEvent.type(screen.getByLabelText('หัวข้อ'), 'ขอปลดระงับ')
    await userEvent.type(screen.getByLabelText(/รายละเอียด/), 'ไม่ได้ทำผิดกฎครับ')
  }

  it('รอพิจารณา → ยื่นซ้ำไม่ได้', async () => {
    mock.onGet('/appeals/mine').reply(200, { appeals: [appeal('PENDING')] })
    renderWithProviders(<SuspendedAppealModal onClose={vi.fn()} />)
    expect(await screen.findByText('รอผู้ดูแลพิจารณา')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ยื่นคำร้อง/ })).not.toBeInTheDocument()
  })

  it('ถูกปฏิเสธ → เห็นเหตุผลและยื่นใหม่ได้', async () => {
    mock.onGet('/appeals/mine').reply(200, { appeals: [appeal('REJECTED', 'ผิดกฎซ้ำ')] })
    renderWithProviders(<SuspendedAppealModal onClose={vi.fn()} />)
    expect(await screen.findByText('ผิดกฎซ้ำ')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ยื่นคำร้องอีกครั้ง' })).toBeInTheDocument()
  })

  it('กรอกสั้นเกินส่งไม่ได้ → กรอกครบแล้วส่งสำเร็จ', async () => {
    mock.onGet('/appeals/mine').reply(401)
    mock.onPost('/appeals').reply(201, { appeal: appeal('PENDING') })
    const { store } = renderWithProviders(<SuspendedAppealModal onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'ยื่นคำร้องขอปลดระงับ' }))
    expect(screen.getByRole('button', { name: 'ส่งคำร้อง' })).toBeDisabled()
    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'ส่งคำร้อง' }))
    expect(await screen.findByText(/ส่งคำร้องเรียบร้อยแล้ว/)).toBeInTheDocument()
    expect(store.getState().ui.latestAppeal?.status).toBe('PENDING')
  })

  it.each([
    [409, {}, 'คุณมีคำร้องที่รอพิจารณาอยู่แล้ว'],
    [401, {}, /หมดเวลาการยืนยันตัวตน/],
    [500, {}, 'ส่งคำร้องไม่สำเร็จ กรุณาลองใหม่'],
  ])('ส่งแล้วได้ %i → แจ้งข้อความที่ตรงสาเหตุ', async (status, data, message) => {
    mock.onGet('/appeals/mine').reply(401)
    mock.onPost('/appeals').reply(status, data)
    renderWithProviders(<SuspendedAppealModal onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'ยื่นคำร้องขอปลดระงับ' }))
    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'ส่งคำร้อง' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })
})

describe('AIReportModal', () => {
  const open = (tryOnId?: string) => {
    const view = renderWithProviders(<AIReportModal />, { user: testUser })
    view.store.dispatch(openAiReport(tryOnId))
    return view
  }
  const send = () => screen.getByRole('button', { name: 'ส่งเรื่อง' })

  it('เปิดจากเมนู → ต้องเลือกภาพและอธิบาย ≥ 10 ตัวอักษรก่อนส่ง', async () => {
    mock.onGet('/tryon/reportable').reply(200, [{ id: 't1', image_url: 'https://img.test/1.png', created_at: '' }])
    mock.onPost('/ai-reports').reply(201, { report: { id: 'r1' } })
    const { store } = open()
    const radio = await screen.findByRole('radio')
    await userEvent.type(screen.getByLabelText(/รายละเอียด/), 'สั้น')
    expect(send()).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/รายละเอียด/), ' แขนเสื้อหายไปข้างหนึ่ง')
    expect(send()).toBeDisabled()
    await userEvent.click(radio)
    await userEvent.click(send())
    expect(await screen.findByText('ส่งเรื่องเรียบร้อยแล้ว')).toBeInTheDocument()
    expect((mock.history.post[0].data as FormData).get('try_on_log_id')).toBe('t1')
    expect(store.getState().ui.reportedTryOnIds).toEqual(['t1'])
  })

  it('เปิดจากภาพผลลัพธ์ → ผูกภาพให้แล้ว และแสดงข้อผิดพลาดจาก backend', async () => {
    mock.onGet('/tryon/t9').reply(200, { id: 't9', image_url: 'https://img.test/9.png' })
    mock.onPost('/ai-reports').reply(409, { message: 'รายงานภาพนี้ไปแล้ว' })
    open('t9')
    expect(await screen.findByRole('img', { name: 'ภาพที่รายงาน' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/รายละเอียด/), 'สีเสื้อเพี้ยนจากของจริง')
    await userEvent.click(send())
    expect(await screen.findByRole('alert')).toHaveTextContent('รายงานภาพนี้ไปแล้ว')
  })

  it('ไม่มีภาพให้รายงาน → แจ้ง และปิดด้วย Esc ได้', async () => {
    mock.onGet('/tryon/reportable').reply(200, [])
    const { store } = open()
    expect(await screen.findByText(/ยังไม่มีภาพที่รายงานได้/)).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(store.getState().ui.isAiReportOpen).toBe(false))
  })
})

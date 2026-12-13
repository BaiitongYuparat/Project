import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import ResultActions from './ResultActions'
import api from '../../services/api'
import { renderWithProviders, testUser } from '../../test/utils'

let mock: MockAdapter
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mock = new MockAdapter(api)
})
afterEach(() => mock.restore())

const open = (over: Partial<Parameters<typeof ResultActions>[0]> = {}) =>
  renderWithProviders(<ResultActions jobId="t1" url="https://img.test/r.png" label="พิม · หน้า" {...over} />, { user: testUser })

describe('ResultActions', () => {
  it('ดาวน์โหลด → ไฟล์ชื่อตาม label', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    let name = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { name = this.download })
    mock.onGet('/tryon/t1/download').reply(200, new Blob(['x']))
    open()
    await userEvent.click(screen.getByRole('button', { name: /ดาวน์โหลด/ }))
    expect(await screen.findByText('บันทึกภาพลงเครื่องแล้ว')).toBeInTheDocument()
    expect(name).toMatch(/^tryon-พ.+หน.+\.png$/)
  })

  it('ดาวน์โหลดไม่สำเร็จ → แจ้ง', async () => {
    mock.onGet('/tryon/t1/download').reply(500)
    open()
    await userEvent.click(screen.getByRole('button', { name: /ดาวน์โหลด/ }))
    expect(await screen.findByText(/ดาวน์โหลดไม่สำเร็จ/)).toBeInTheDocument()
  })

  it('เบราว์เซอร์แชร์ไม่ได้ → คัดลอกลิงก์', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('button', { name: 'แชร์' }))
    expect(await screen.findByText('คัดลอกลิงก์ภาพแล้ว')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe('https://img.test/r.png')
  })

  it('ปุ่มรายงาน: เปิด modal ผูกกับภาพนี้ / ซ่อนเมื่อรายงานแล้วหรือรายงานไม่ได้', async () => {
    const { store, unmount } = open()
    await userEvent.click(screen.getByRole('button', { name: /รายงานภาพนี้/ }))
    expect(store.getState().ui).toMatchObject({ isAiReportOpen: true, aiReportTryOnId: 't1' })
    unmount()

    const reported = open({ reported: true })
    expect(screen.getByText('ภาพนี้ถูกรายงานแล้ว')).toBeInTheDocument()
    reported.unmount()

    open({ reportable: false })
    expect(screen.queryByRole('button', { name: /รายงานภาพนี้/ })).not.toBeInTheDocument()
  })
})

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import StoreManagement from './storemanagement/StoreManagement'
import StoreDetail from './storemanagement/StoreDetail'
import OwnerTransferRequests from './storemanagement/OwnerTransferRequests'
import api from '../../services/api'
import { renderPage } from '../../test/utils'

const brand = (id: string, status: string, over = {}) => ({
  id, brand_name: `ร้าน ${id}`, owner_name: `เจ้าของ ${id}`, email: `${id}@x.com`, store_url: null, status, created_at: '2020-01-01',
  phone_number: null, ebiz_reg_no: '123', ebiz_file_url: 'https://files.test/doc.pdf', ...over,
})

let mock: MockAdapter
let confirm: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  mock = new MockAdapter(api)
})
afterEach(() => mock.restore())

const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))

describe('StoreManagement', () => {
  it('ร้านรออนุมัติขึ้นก่อน กรองและค้นหาได้', async () => {
    mock.onGet('/admin/brands').reply(200, [brand('A', 'APPROVED'), brand('R', 'REJECTED'), brand('P', 'PENDING')])
    renderPage(<StoreManagement />)
    const table = within(await screen.findByRole('table'))
    const names = () => table.queryAllByText(/^ร้าน .$/).map((n) => n.textContent)
    expect(names()).toEqual(['ร้าน P', 'ร้าน A', 'ร้าน R'])
    await userEvent.selectOptions(screen.getAllByRole('combobox')[0], 'APPROVED')
    expect(names()).toEqual(['ร้าน A'])
    await userEvent.type(screen.getByPlaceholderText(/ค้นหาชื่อร้านค้า/), 'ไม่มี')
    expect(screen.getByText('ไม่พบร้านค้าที่ตรงกับเงื่อนไข')).toBeInTheDocument()
  })

  it('แบ่งหน้า หน้าละ 10 / โหลดไม่ได้ → ลองใหม่', async () => {
    mock.onGet('/admin/brands').reply(500)
    renderPage(<StoreManagement />)
    await screen.findByText(/ไม่สามารถโหลดข้อมูลร้านค้าได้/)
    mock.onGet('/admin/brands').reply(200, Array.from({ length: 11 }, (_, i) => brand(`n${i}`, 'PENDING')))
    await click('ลองใหม่')
    expect(await screen.findByText('แสดง 1–10 จาก 11 ร้านค้า')).toBeInTheDocument()
    await click('หน้าถัดไป')
    expect(screen.getByText('แสดง 11–11 จาก 11 ร้านค้า')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'หน้าถัดไป' })).toBeDisabled()
  })
})

describe('StoreDetail', () => {
  const open = async (status: string) => {
    mock.onGet('/admin/brands/b1').reply(200, brand('b1', status))
    renderPage(<StoreDetail />, { path: '/superadmin/store-management/:id', route: '/superadmin/store-management/b1' })
    await screen.findByText('ร้าน b1')
  }

  it('ร้านรออนุมัติ: อนุมัติ → ส่งสถานะ และปุ่มเปลี่ยนเป็นระงับ', async () => {
    await open('PENDING')
    expect(screen.getByRole('link', { name: 'เปิดไฟล์' })).toHaveAttribute('href', 'https://files.test/doc.pdf')
    mock.onPut('/admin/brands/b1/status').reply(200, brand('b1', 'APPROVED'))
    await click('อนุมัติ')
    expect(await screen.findByRole('button', { name: 'ระงับ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'อนุมัติ' })).not.toBeInTheDocument()
    expect(JSON.parse(mock.history.put[0].data)).toEqual({ status: 'APPROVED' })
  })

  it('ไม่ยืนยัน → ไม่ยิง API', async () => {
    await open('PENDING')
    confirm.mockReturnValue(false)
    await click('ปฏิเสธ')
    await click('ลบ')
    expect([...mock.history.put, ...mock.history.delete]).toHaveLength(0)
  })

  it('ระงับร้านที่เปิดอยู่: เตือนผลกระทบก่อน / ไม่สำเร็จ → สถานะไม่เปลี่ยน', async () => {
    await open('APPROVED')
    mock.onPut('/admin/brands/b1/status').replyOnce(500).onPut('/admin/brands/b1/status').reply(200, brand('b1', 'REJECTED'))
    await click('ระงับ')
    expect(confirm).toHaveBeenLastCalledWith(expect.stringMatching(/ไม่สามารถเข้าใช้งาน/))
    expect(await screen.findByText('ไม่สามารถอัปเดตสถานะได้')).toBeInTheDocument()
    await click('ระงับ')
    expect(await screen.findByText(/ถูกระงับ\/ปฏิเสธ/)).toBeInTheDocument()
  })

  it('ลบร้าน → กลับหน้ารายชื่อ / ลบไม่ได้ → อยู่หน้าเดิม', async () => {
    await open('REJECTED')
    mock.onDelete('/admin/brands/b1').replyOnce(409).onDelete('/admin/brands/b1').reply(204)
    await click('ลบ')
    expect(await screen.findByText('ไม่สามารถลบร้านค้าได้')).toBeInTheDocument()
    await click('ลบ')
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/superadmin\/store-management$/))
  })
})

describe('OwnerTransferRequests', () => {
  const request = (id: string, status: string) => ({
    id, brand_id: 'b1', current_owner_member_id: 'm1', current_owner_email: 'old@x.com', new_owner_email: `${id}@x.com`, status, requested_by: 'u1',
    decided_by: null, decided_at: null, created_at: '2026-01-01', brand: { id: 'b1', brand_name: `ร้าน ${id}`, slug: 'a', status: 'APPROVED' },
    requester: { id: 'u1', name: 'เก่า', email: 'old@x.com' },
  })
  const url = '/admin/owner-transfer-requests'
  const open = async () => {
    mock.onGet(/status=PENDING/).reply(200, [])
    mock.onGet(url).reply(200, { requests: [request('new', 'PENDING'), request('done', 'APPROVED')] })
    const view = renderPage(<OwnerTransferRequests />)
    await screen.findByRole('table')
    return view
  }
  const detail = async () => {
    await userEvent.click(within(screen.getByRole('table')).getByRole('button', { name: 'ดูรายละเอียด' }))
    return within(screen.getByRole('dialog'))
  }

  it('เริ่มที่แท็บรอพิจารณา / คำขอที่ตัดสินแล้วไม่มีปุ่มตัดสิน', async () => {
    await open()
    expect(within(screen.getByRole('table')).queryByText('ร้าน done')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^อนุมัติแล้ว/ }))
    const modal = await detail()
    expect(modal.queryByRole('button', { name: /อนุมัติเปลี่ยน OWNER/ })).not.toBeInTheDocument()
  })

  it.each([
    ['APPROVED', /อนุมัติเปลี่ยน OWNER/, 'อนุมัติและเปลี่ยน OWNER เรียบร้อย'],
    ['REJECTED', /ปฏิเสธคำขอ/, 'ปฏิเสธคำขอเปลี่ยน OWNER เรียบร้อย'],
  ])('%s → ส่งผล ปิด modal และออกจากแท็บรอ', async (decision, button, toast) => {
    await open()
    mock.onPost(`${url}/new/decision`).reply(200, { message: 'ok', request: { id: 'new', status: decision } })
    await userEvent.click((await detail()).getByRole('button', { name: button }))
    expect(await screen.findByText(toast)).toBeInTheDocument()
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ decision })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('ไม่พบคำขอที่ตรงกับเงื่อนไข')).toBeInTheDocument()
  })

  it('ไม่ยืนยัน → ไม่ยิง / server ปฏิเสธ → แสดงเหตุผลใน modal', async () => {
    await open()
    const modal = await detail()
    confirm.mockReturnValue(false)
    await userEvent.click(modal.getByRole('button', { name: /อนุมัติเปลี่ยน OWNER/ }))
    expect(mock.history.post).toHaveLength(0)
    confirm.mockReturnValue(true)
    mock.onPost(`${url}/new/decision`).reply(409, { error: 'OWNER เปลี่ยนไปแล้ว' })
    await userEvent.click(modal.getByRole('button', { name: /อนุมัติเปลี่ยน OWNER/ }))
    expect(await modal.findByRole('alert')).toHaveTextContent('OWNER เปลี่ยนไปแล้ว')
  })
})

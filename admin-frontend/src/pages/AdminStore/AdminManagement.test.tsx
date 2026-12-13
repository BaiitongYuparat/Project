import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import AdminManagement from './AdminManagement'
import api from '../../services/api'
import { renderPage, shopAdmin } from '../../test/utils'

const member = (id: string, role: 'OWNER' | 'ADMIN') => ({
  id, role, name: `คุณ${id}`, email: `${id}@x.com`, created_at: '2026-01-01', brand_id: 'b1', brand_name: 'Shop A', brand_status: 'APPROVED',
})
const owner = member('boss', 'OWNER')
const staff = member('staff', 'ADMIN')

let mock: MockAdapter
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mock = new MockAdapter(api)
})
afterEach(() => mock.restore())

const open = async (currentRole: 'OWNER' | 'ADMIN', request: unknown = null) => {
  mock.onGet('/brands/shop-a/members').reply(200, { currentRole, members: [owner, staff] })
  mock.onGet('/brands/shop-a/members/owner-transfer').reply(200, { request })
  renderPage(<AdminManagement />, { admin: shopAdmin, path: '/shopadmin/:slug/admin', route: '/shopadmin/shop-a/admin' })
  await screen.findByText('คุณboss')
}
const row = (name: string) => within(screen.getByText(name).closest('tr')!)

describe('สิทธิ์ลบสมาชิก', () => {
  it('OWNER → ไม่มีปุ่มลบที่แถว OWNER มีเฉพาะแถว ADMIN', async () => {
    await open('OWNER')
    expect(row('คุณboss').queryByRole('button', { name: 'ลบ' })).not.toBeInTheDocument()
    expect(row('คุณstaff').getByRole('button', { name: 'ลบ' })).toBeInTheDocument()
  })

  it('ADMIN → ดูรายชื่อได้อย่างเดียว ไม่มีปุ่มลบ/เพิ่มสมาชิก', async () => {
    await open('ADMIN')
    expect(screen.getByText('คุณstaff')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ลบ' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ เพิ่มสมาชิก' })).not.toBeInTheDocument()
  })

  it('ยืนยันก่อนลบ: ยกเลิก → ไม่ยิง / ยืนยัน → ลบแล้วหายจากตาราง', async () => {
    await open('OWNER')
    mock.onDelete('/brands/shop-a/members/staff').reply(200, { message: 'ok' })
    await userEvent.click(row('คุณstaff').getByRole('button', { name: 'ลบ' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ยกเลิก' }))
    expect(mock.history.delete).toHaveLength(0)

    await userEvent.click(row('คุณstaff').getByRole('button', { name: 'ลบ' }))
    mock.onGet('/brands/shop-a/members').reply(200, { currentRole: 'OWNER', members: [owner] })
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ลบ' }))
    expect(await screen.findByText('คุณstaff ถูกลบออกจากร้านแล้ว')).toBeInTheDocument()
    expect(screen.queryByText('staff@x.com')).not.toBeInTheDocument()
    expect(mock.history.delete).toHaveLength(1)
  })

  it('server ปฏิเสธการลบ → แจ้งเหตุผล และสมาชิกยังอยู่', async () => {
    await open('OWNER')
    mock.onDelete('/brands/shop-a/members/staff').reply(403, { message: 'ไม่มีสิทธิ์ลบ' })
    await userEvent.click(row('คุณstaff').getByRole('button', { name: 'ลบ' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ลบ' }))
    expect(await screen.findByText('ไม่มีสิทธิ์ลบ')).toBeInTheDocument()
    expect(screen.getByText('staff@x.com')).toBeInTheDocument()
  })
})

describe('เพิ่มสมาชิก', () => {
  const add = async (email: string) => {
    await userEvent.click(screen.getByRole('button', { name: '+ เพิ่มสมาชิก' }))
    await userEvent.type(screen.getByLabelText('ที่อยู่อีเมล'), email)
    await userEvent.click(screen.getByRole('button', { name: '+ เพิ่มสมาชิก' }))
  }

  it('สำเร็จ → ส่งอีเมล แล้วปิดฟอร์ม', async () => {
    await open('OWNER')
    mock.onPost('/brands/shop-a/members').reply(201, { message: 'ok', member: member('new', 'ADMIN') })
    await add('new@x.com')
    expect(await screen.findByText('new@x.com ถูกเพิ่มเป็น ADMIN แล้ว')).toBeInTheDocument()
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ email: 'new@x.com' })
    expect(screen.queryByLabelText('ที่อยู่อีเมล')).not.toBeInTheDocument()
  })

  it('ไม่พบบัญชี → แสดงเหตุผลในฟอร์ม', async () => {
    await open('OWNER')
    mock.onPost('/brands/shop-a/members').reply(404, { message: 'ไม่พบผู้ใช้นี้' })
    await add('ghost@x.com')
    expect(await screen.findByText('ไม่พบผู้ใช้นี้')).toBeInTheDocument()
    expect(screen.getByLabelText('ที่อยู่อีเมล')).toHaveValue('ghost@x.com')
  })
})

describe('ขอเปลี่ยน OWNER', () => {
  const openModal = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'ขอเปลี่ยน OWNER' }))
    return within(screen.getByRole('dialog'))
  }

  it('ADMIN ยื่นไม่ได้ (ไม่มีปุ่ม)', async () => {
    await open('ADMIN')
    expect(screen.queryByRole('button', { name: 'ขอเปลี่ยน OWNER' })).not.toBeInTheDocument()
  })

  it('มีคำขอรออยู่ → ยื่นซ้ำไม่ได้ และบอกว่ารออนุมัติ', async () => {
    await open('OWNER', { id: 'r1', status: 'PENDING', new_owner_email: 'next@x.com' })
    expect(await screen.findByText('next@x.com')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ขอเปลี่ยน OWNER' })).not.toBeInTheDocument()
  })

  it('ใส่อีเมลตัวเอง → ไม่ยิง API', async () => {
    await open('OWNER')
    const modal = await openModal()
    await userEvent.type(modal.getByLabelText('อีเมลของ OWNER คนใหม่'), 'BOSS@x.com')
    await userEvent.click(modal.getByRole('button', { name: 'ส่งคำขอ' }))
    expect(await modal.findByText(/ต้องไม่ใช่อีเมลของเจ้าของร้านคนปัจจุบัน/)).toBeInTheDocument()
    expect(mock.history.post).toHaveLength(0)
  })

  it('สำเร็จ → ปิด modal และขึ้นสถานะรอ / ไม่สำเร็จ → แสดงเหตุผล', async () => {
    await open('OWNER')
    const modal = await openModal()
    await userEvent.type(modal.getByLabelText('อีเมลของ OWNER คนใหม่'), 'next@x.com')
    mock.onPost('/brands/shop-a/members/owner-transfer').reply(400, { message: 'ไม่พบบัญชีนี้' })
    await userEvent.click(modal.getByRole('button', { name: 'ส่งคำขอ' }))
    expect(await modal.findByText('ไม่พบบัญชีนี้')).toBeInTheDocument()

    const request = { id: 'r1', status: 'PENDING', new_owner_email: 'next@x.com' }
    mock.onPost('/brands/shop-a/members/owner-transfer').reply(201, { message: 'ส่งแล้ว', request })
    mock.onGet('/brands/shop-a/members/owner-transfer').reply(200, { request })
    await userEvent.click(modal.getByRole('button', { name: 'ส่งคำขอ' }))
    expect(await screen.findByText('ส่งแล้ว')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText(/ที่กำลังรอ Super Admin อนุมัติ/)).toBeInTheDocument()
  })
})

it('โหลดสมาชิกไม่ได้ → แจ้ง แล้วลองใหม่ได้', async () => {
  mock.onGet('/brands/shop-a/members').reply(500, { message: 'ระบบขัดข้อง' })
  mock.onGet('/brands/shop-a/members/owner-transfer').reply(500)
  renderPage(<AdminManagement />, { admin: shopAdmin, path: '/shopadmin/:slug/admin', route: '/shopadmin/shop-a/admin' })
  expect(await screen.findByText('ระบบขัดข้อง')).toBeInTheDocument()
  mock.onGet('/brands/shop-a/members').reply(200, { currentRole: 'OWNER', members: [owner] })
  await userEvent.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
  expect(await screen.findByText('คุณboss')).toBeInTheDocument()
})

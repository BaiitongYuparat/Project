import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import StoreSettings from './StoreSettings'
import api from '../../services/api'
import { getBrandSettings } from '../../services/ShopAdmin/brandService'
import { formOf, renderPage, shopAdmin } from '../../test/utils'

const brand = {
  id: 'b1', brand_name: 'Shop A', slug: 'shop-a', email: 'o@x.com', phone_number: null, store_url: null, status: 'APPROVED',
  description: 'ร้านชุด', address: null, facebook_url: null, instagram_url: null, line_id: null, logo_url: null, created_at: '2026-01-01',
}

let mock: MockAdapter
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  URL.createObjectURL = vi.fn(() => 'blob:logo')
  URL.revokeObjectURL = vi.fn()
  mock = new MockAdapter(api)
  mock.onGet('/brands/shop-a').reply(200, brand)
})
afterEach(() => mock.restore())

const open = async () => {
  const view = renderPage(<StoreSettings />, { admin: shopAdmin, path: '/shopadmin/:slug/settings', route: '/shopadmin/shop-a/settings' })
  await screen.findByLabelText('ชื่อร้าน')
  return view
}
const save = () => userEvent.click(screen.getByRole('button', { name: 'บันทึกการเปลี่ยนแปลง' }))

describe('StoreSettings', () => {
  it('แก้ข้อมูล + โลโก้ → ส่งครบใน FormData', async () => {
    const { container } = await open()
    await userEvent.clear(screen.getByLabelText('ชื่อร้าน'))
    await userEvent.type(screen.getByLabelText('ชื่อร้าน'), 'ร้านใหม่')
    await userEvent.type(screen.getByLabelText('Line ID'), '@new')
    const logo = new File(['x'], 'logo.png', { type: 'image/png' })
    await userEvent.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, logo)
    expect(screen.getByAltText(/^โลโก้ร้าน/)).toHaveAttribute('src', 'blob:logo')

    mock.onPatch('/brands/shop-a').reply(200, { message: 'ok', brand: { ...brand, brand_name: 'ร้านใหม่' } })
    await save()
    expect(await screen.findByText('บันทึกข้อมูลร้านเรียบร้อยแล้ว')).toBeInTheDocument()
    const form = formOf(mock.history.patch[0])
    expect([form.text('brand_name'), form.text('line_id'), form.text('description')]).toEqual(['ร้านใหม่', '@new', 'ร้านชุด'])
    expect(form.text('logo')).toBeInstanceOf(File)
  })

  it('ชื่อร้านว่าง → บันทึกไม่ได้ / ช่องระบบ (slug) แก้ไม่ได้', async () => {
    await open()
    expect(screen.getByDisplayValue('shop-a')).toBeDisabled()
    await userEvent.clear(screen.getByLabelText('ชื่อร้าน'))
    expect(screen.getByRole('button', { name: 'บันทึกการเปลี่ยนแปลง' })).toBeDisabled()
  })

  it('ยกเลิกรูปที่เลือก → ไม่ส่งโลโก้', async () => {
    const { container } = await open()
    await userEvent.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, new File(['x'], 'a.png', { type: 'image/png' }))
    await userEvent.click(screen.getByRole('button', { name: 'ยกเลิกรูปที่เลือก' }))
    mock.onPatch('/brands/shop-a').reply(200, { message: 'ok', brand })
    await save()
    await screen.findByText('บันทึกข้อมูลร้านเรียบร้อยแล้ว')
    expect(formOf(mock.history.patch[0]).text('logo')).toBeNull()
  })

  it('บันทึกไม่สำเร็จ → แสดงเหตุผล และค่าที่กรอกไม่หาย', async () => {
    await open()
    await userEvent.type(screen.getByLabelText('เบอร์โทรศัพท์'), '12')
    mock.onPatch('/brands/shop-a').reply(400, { message: 'เบอร์โทรไม่ถูกต้อง' })
    await save()
    expect(await screen.findByText('เบอร์โทรไม่ถูกต้อง')).toBeInTheDocument()
    expect(screen.getByLabelText('เบอร์โทรศัพท์')).toHaveValue('12')
  })

  it('โหลดไม่ได้ → แจ้ง ไม่แสดงฟอร์ม', async () => {
    mock.onGet('/brands/shop-a').reply(403, { message: 'ไม่มีสิทธิ์เข้าถึงร้านนี้' })
    renderPage(<StoreSettings />, { admin: shopAdmin, path: '/shopadmin/:slug/settings', route: '/shopadmin/shop-a/settings' })
    expect(await screen.findByText('ไม่มีสิทธิ์เข้าถึงร้านนี้')).toBeInTheDocument()
    expect(screen.queryByLabelText('ชื่อร้าน')).not.toBeInTheDocument()
  })

  it('บันทึกแล้วเปิดหน้านี้ใหม่ → ต้องได้ข้อมูลล่าสุด', async () => {
    await open()
    const updated = { ...brand, brand_name: 'ร้านใหม่' }
    mock.onPatch('/brands/shop-a').reply(200, { message: 'ok', brand: updated })
    mock.onGet('/brands/shop-a').reply(200, updated)
    await save()
    await screen.findByText('บันทึกข้อมูลร้านเรียบร้อยแล้ว')
    await waitFor(async () => expect((await getBrandSettings('shop-a')).brand_name).toBe('ร้านใหม่'))
  })
})

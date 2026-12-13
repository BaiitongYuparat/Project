import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import SizeChartForm from './SizeChartForm'
import SizeChartManagement from './SizeChartManagement'
import api from '../../services/api'
import { renderPage, shopAdmin } from '../../test/utils'

const row = (size: string, chest: number | null = null) => ({ id: size, size, chest, waist: null, hips: null, length: null, sort_order: 0 })
const chart = {
  id: 'c1', name: 'Summer', gender: 'FEMALE', is_freesize: false, brand_id: 'b1', created_at: '', updated_at: '', product_count: 0,
  entries: [{ id: 'e1', category: 'top', rows: [row('S', 80), row('M', 84)] }],
}

let mock: MockAdapter
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mock = new MockAdapter(api)
  mock.onGet('/brands/size-chart-templates').reply(200, {
    templates: [
      { id: 't1', name: 'U', gender: 'UNISEX', category: 'top', rows: [row('U1', 90)] },
      { id: 't2', name: 'F', gender: 'FEMALE', category: 'top', rows: [row('F1', 78)] },
    ],
  })
})
afterEach(() => mock.restore())

const openNew = () => renderPage(<SizeChartForm />, { admin: shopAdmin, path: '/shopadmin/:slug/size-charts/new', route: '/shopadmin/shop-a/size-charts/new' })
const openEdit = () => renderPage(<SizeChartForm />, { admin: shopAdmin, path: '/shopadmin/:slug/size-charts/:id/edit', route: '/shopadmin/shop-a/size-charts/c1/edit' })
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const submit = () => click('สร้างตาราง')
const sent = () => JSON.parse(mock.history.post[0].data)

describe('SizeChartForm', () => {
  it('ตรวจทีละข้อ: ไม่มีชื่อ → ไม่มีหมวด → ไม่มีไซส์', async () => {
    openNew()
    await submit()
    expect(screen.getByText('กรุณาตั้งชื่อตารางไซส์')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/ชื่อตาราง/), 'A')
    await submit()
    expect(screen.getByText('เลือกอย่างน้อย 1 หมวดหมู่')).toBeInTheDocument()
    await click('top')
    await submit()
    expect(screen.getByText('หมวด "Top" ต้องมีไซส์อย่างน้อย 1 แถว')).toBeInTheDocument()
    expect(mock.history.post).toHaveLength(0)
  })

  it('สร้างสำเร็จ → ค่าว่างส่งเป็น null', async () => {
    mock.onPost('/brands/shop-a/size-charts').reply(201, { chart })
    openNew()
    await userEvent.type(screen.getByLabelText(/ชื่อตาราง/), 'Summer')
    await click('หญิง')
    await click('dress')
    await userEvent.type(screen.getByPlaceholderText('S, M, L...'), 'M')
    await userEvent.type(screen.getAllByPlaceholderText('—')[0], '88')
    await submit()
    await waitFor(() => expect(mock.history.post).toHaveLength(1))
    expect(sent()).toEqual({
      name: 'Summer', gender: 'FEMALE', is_freesize: false,
      entries: [{ category: 'dress', rows: [{ size: 'M', chest: '88', waist: null, hips: null, length: null }] }],
    })
  })

  it('ตาราง standard → เลือกตัวที่ตรงเพศก่อน / ไม่มี → แจ้ง', async () => {
    openNew()
    await click('หญิง')
    await click('top')
    await waitFor(() => expect(mock.history.get).toHaveLength(1))
    await click('เริ่มจากตาราง standard')
    expect(screen.getByDisplayValue('F1')).toBeInTheDocument()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await click('top')
    await click('bottom')
    await click('เริ่มจากตาราง standard')
    expect(screen.getByText('ไม่พบตาราง standard สำหรับหมวดหมู่นี้')).toBeInTheDocument()
  })

  it('เอาหมวดที่กรอกไว้ออก → ถามยืนยัน / ยกเลิกแล้วข้อมูลยังอยู่', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    openNew()
    await click('หญิง')
    await click('top')
    await waitFor(() => expect(mock.history.get).toHaveLength(1))
    await click('เริ่มจากตาราง standard')
    await click('top')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(screen.getByDisplayValue('F1')).toBeInTheDocument()
  })

  it('เปิด Free Size ตอนมีหลายแถวที่กรอกไว้ → ถามยืนยัน / ปิด Free Size แล้วชื่อ FREESIZE ถูกล้าง', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    openNew()
    await click('top')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มแถวไซส์' }))
    await userEvent.type(screen.getAllByPlaceholderText('S, M, L...')[1], 'M')
    await userEvent.click(screen.getByRole('checkbox'))
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('checkbox')).not.toBeChecked()

    confirm.mockReturnValue(true)
    await userEvent.click(screen.getByRole('checkbox'))
    expect(screen.getAllByDisplayValue('FREESIZE')).toHaveLength(1)
    await userEvent.click(screen.getByRole('checkbox'))
    expect(screen.queryByDisplayValue('FREESIZE')).not.toBeInTheDocument()
  })

  it('ชิป set เปิดตารางท่อนบน + ท่อนล่าง / Free Size เหลือแถวเดียวต่อหมวด', async () => {
    openNew()
    await click('set')
    expect(screen.getByText('ตารางไซส์ — Set — ท่อนบน')).toBeInTheDocument()
    expect(screen.getByText('ตารางไซส์ — Set — ท่อนล่าง')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'เพิ่มแถวไซส์' })[0])
    expect(screen.getAllByPlaceholderText('S, M, L...')).toHaveLength(3)
    await userEvent.click(screen.getByRole('checkbox'))
    expect(screen.getAllByDisplayValue('FREESIZE')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'เพิ่มแถวไซส์' })).not.toBeInTheDocument()
  })

  it('เปิด set หลังกรอก top/bottom แล้ว → คัดลอกแถวมาเป็นค่าเริ่มต้น แก้แยกได้ / บันทึกส่ง set_top + set_bottom', async () => {
    mock.onPost('/brands/shop-a/size-charts').reply(201, { chart })
    openNew()
    await userEvent.type(screen.getByLabelText(/ชื่อตาราง/), 'Collection 1')
    await click('top')
    await userEvent.type(screen.getByPlaceholderText('S, M, L...'), 'M')
    await click('set')
    // ท่อนบนของ set คัดลอกชื่อไซส์ M จาก top มาแล้ว (top 1 + set_top 1)
    expect(screen.getAllByDisplayValue('M')).toHaveLength(2)
    await userEvent.type(screen.getAllByDisplayValue('M')[1], 'L')
    expect(screen.getByDisplayValue('ML')).toBeInTheDocument()
    expect(screen.getByDisplayValue('M')).toBeInTheDocument()

    await userEvent.type(screen.getAllByPlaceholderText('S, M, L...')[2], 'M')
    await submit()
    await waitFor(() => expect(mock.history.post).toHaveLength(1))
    const sent = JSON.parse(mock.history.post[0].data).entries.map((entry: { category: string }) => entry.category)
    expect(sent).toEqual(['top', 'set_top', 'set_bottom'])
  })

  it('เปิด Free Size ก่อนแล้วค่อยเลือกหมวด → ต้องส่ง size เป็น FREESIZE', async () => {
    mock.onPost('/brands/shop-a/size-charts').reply(201, { chart })
    openNew()
    await userEvent.type(screen.getByLabelText(/ชื่อตาราง/), 'Free')
    await userEvent.click(screen.getByRole('checkbox'))
    await click('top')
    await submit()
    await waitFor(() => expect(mock.history.post).toHaveLength(1))
    expect(sent().entries[0].rows[0].size).toBe('FREESIZE')
  })

  it('แก้ไข: โหลดค่าเดิม ลบแถว แล้ว PUT / server ปฏิเสธ → แสดงเหตุผล', async () => {
    mock.onGet('/brands/shop-a/size-charts/c1').reply(200, { chart })
    mock.onPut('/brands/shop-a/size-charts/c1').reply(409, { message: 'มีสินค้าใช้ตารางนี้อยู่' })
    openEdit()
    expect(await screen.findByDisplayValue('Summer')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'ลบแถวไซส์' })[0])
    await click('บันทึกการแก้ไข')
    expect(await screen.findByText('มีสินค้าใช้ตารางนี้อยู่')).toBeInTheDocument()
    expect(JSON.parse(mock.history.put[0].data).entries[0].rows).toEqual([{ size: 'M', chest: '84', waist: null, hips: null, length: null }])
  })
})

describe('SizeChartManagement', () => {
  it('ลบตารางต้องยืนยันก่อน / server ไม่ยอมลบ → แจ้งเหตุผล', async () => {
    mock.onGet('/brands/shop-a/size-charts').reply(200, { charts: [chart] })
    mock.onDelete('/brands/shop-a/size-charts/c1').reply(409, { message: 'มีสินค้าใช้ตารางนี้อยู่' })
    const { container } = renderPage(<SizeChartManagement />, { admin: shopAdmin, path: '/shopadmin/:slug/size-charts', route: '/shopadmin/shop-a/size-charts' })
    await screen.findByText('Summer')
    const remove = within(container).getAllByRole('button').find((b) => /ลบ/.test(b.textContent + (b.getAttribute('aria-label') ?? '')))!
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await userEvent.click(remove)
    expect(mock.history.delete).toHaveLength(0)
    confirm.mockReturnValue(true)
    await userEvent.click(remove)
    expect(await screen.findByText('มีสินค้าใช้ตารางนี้อยู่')).toBeInTheDocument()
  })
})

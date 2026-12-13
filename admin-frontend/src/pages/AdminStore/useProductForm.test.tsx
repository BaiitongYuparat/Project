import type { ChangeEvent, ReactNode } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import MockAdapter from 'axios-mock-adapter'

import { draftKey, hasPendingDraft, resolveWizardStep, useProductForm } from './useProductForm'
import api from '../../services/api'
import { invalidateAll } from '../../services/cache'
import { formOf } from '../../test/utils'

const row = (size: string, chest: number | null = null) => ({ id: size, size, chest, waist: null, hips: null, length: null, sort_order: 0 })
const template = (id: string, gender: string, category: string) => ({ id, name: id, gender, category, rows: [row(id, 80)] })
const chart = (id: string, categories: string[], over = {}) => ({
  id, name: id, gender: 'UNISEX', is_freesize: false, brand_id: 'b1', created_at: '', updated_at: '',
  entries: categories.map((category) => ({ id: `${id}-${category}`, category, rows: [row(`${id}-${category}`, 84)] })), ...over,
})
const image = (id: string, view: string, over = {}) => ({
  id, view, color_id: 'red', s3_key: id, image_url: `https://img.test/${id}`, sort_order: 0, quality_status: 'PASSED', ...over,
})
const product = (over = {}) => ({
  id: 'p1', brand_id: 'b1', name: 'เสื้อเดิม', category: 'top', gender: 'FEMALE', fabric: null, seasons: [], occasions: [], price: 590,
  description: null, sku: 'SKU1', is_active: true, created_at: '', updated_at: '', size_chart_id: null, size_chart: null,
  size_charts: [{ size: 'M', chest: 84, waist: null, hips: null, length: null }],
  images: [image('i1', 'FRONT')], colors: [{ id: 'red', name: 'แดง', hex: '#f00', images: [image('i1', 'FRONT'), image('i2', 'BACK')] }], ...over,
})
const file = (name = 'a.png') => new File(['x'], name, { type: 'image/png' })

let mock: MockAdapter
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  invalidateAll()
  mock = new MockAdapter(api)
  mock.onGet('/brands/size-chart-templates').reply(200, { templates: [template('U-TOP', 'UNISEX', 'top'), template('F-DRESS', 'FEMALE', 'dress')] })
  mock.onGet('/brands/product-options').reply(200, { options: { seasons: ['summer'], occasions: ['work'] } })
  mock.onGet('/brands/shop-a/size-charts').reply(200, { charts: [] })
  mock.onGet('/brands/shop-a/products').reply(200, { products: [] })
})
afterEach(() => mock.restore())

const setup = async (productId: string | null = null, route = '/') => {
  const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
  const view = renderHook(() => useProductForm('shop-a', productId), { wrapper })
  await waitFor(() => expect(view.result.current.loading).toBe(false))
  return view
}
type Hook = Awaited<ReturnType<typeof setup>>['result']

const type = (hook: Hook, name: string, value: string) =>
  act(() => hook.current.handleChange({ target: { name, value } } as ChangeEvent<HTMLInputElement>))
const addColor = (hook: Hook, name: string, front = true) => {
  act(() => hook.current.handleAddColor())
  const index = hook.current.form.colors.length - 1
  act(() => hook.current.handleUpdateColor(index, { name }))
  if (front) act(() => hook.current.handleColorImageChange(index, 'FRONT', file()))
}
const fillBasics = (hook: Hook, category = 'top') => {
  type(hook, 'name', 'เสื้อใหม่')
  act(() => hook.current.handleCategoryChange(category))
}
const submit = async (hook: Hook) => {
  let ok = false
  await act(async () => { ok = await hook.current.submitProduct() })
  return ok
}

it('resolveWizardStep: รับทั้งชื่อและเลข ค่านอกช่วงเป็น null', () => {
  expect(['images', '3', '9', 'x', null].map(resolveWizardStep)).toEqual([2, 3, null, null, null])
})

describe('ตรวจแต่ละขั้นก่อนไปต่อ', () => {
  it('ขั้น 1: ต้องมีชื่อและหมวด แล้วถึงไปขั้น 2', async () => {
    const { result } = await setup()
    act(() => result.current.goNext())
    expect(result.current).toMatchObject({ step: 0, error: 'กรุณากรอกชื่อสินค้า' })
    type(result, 'name', 'เสื้อ')
    act(() => result.current.goNext())
    expect(result.current.error).toBe('กรุณาเลือกหมวดหมู่')
    act(() => result.current.handleCategoryChange('top'))
    act(() => result.current.goNext())
    expect(result.current).toMatchObject({ step: 1, error: '' })
  })

  it('ขั้น 2: หมวดเสื้อผ้าต้องมีไซส์ / accessories ไม่ต้อง', async () => {
    const { result } = await setup()
    fillBasics(result)
    act(() => result.current.handleRemoveSizeRow(0))
    expect(result.current.validateStep(1)).toBe('ต้องมีตารางไซส์อย่างน้อย 1 แถวสำหรับหมวดหมู่นี้')
    act(() => result.current.handleCategoryChange('accessories'))
    expect(result.current.validateStep(1)).toBeNull()
  })

  it('ขั้น 2: ตารางของร้านต้องมีหมวดนั้น และ set ต้องมีทั้ง top + bottom', async () => {
    mock.onGet('/brands/shop-a/size-charts').reply(200, { charts: [chart('TOP', ['top']), chart('BOTH', ['top', 'bottom'])] })
    const { result } = await setup()
    fillBasics(result, 'set')
    act(() => result.current.handleSizeChartChange('TOP'))
    expect(result.current.validateStep(1)).toMatch(/ต้องใช้ตารางที่มีทั้งท่อนบน/)
    act(() => result.current.handleSizeChartChange('BOTH'))
    expect(result.current.validateStep(1)).toBeNull()
    act(() => result.current.handleCategoryChange('dress'))
    act(() => result.current.handleSizeChartChange('BOTH'))
    expect(result.current.validateStep(1)).toMatch(/ไม่มีข้อมูลสำหรับหมวด "dress"/)
  })

  it('ขั้น 3: ต้องมีสี ทุกสีต้องมีรูปด้านหน้า และสีที่มีรูปต้องมีชื่อ', async () => {
    const { result } = await setup()
    fillBasics(result)
    expect(result.current.validateStep(2)).toMatch(/อย่างน้อย 1 สี/)
    addColor(result, 'ดำ', false)
    act(() => result.current.handleColorImageChange(0, 'BACK', file()))
    expect(result.current.validateStep(2)).toBe('สี "ดำ" ต้องมีรูปภาพด้านหน้าอย่างน้อย 1 รูป')
    act(() => result.current.handleColorImageChange(0, 'FRONT', file()))
    expect(result.current.validateStep(2)).toBeNull()
    addColor(result, '')
    expect(result.current.validateStep(2)).toBe('กรุณาตั้งชื่อสีให้ครบทุกสีที่เพิ่มรูป')
  })

  it('ขั้น 3: สินค้า set ต้องมีรูปเต็มชุดด้านหน้า — มีแค่ TOP ไม่พอ', async () => {
    const { result } = await setup()
    fillBasics(result, 'set')
    addColor(result, 'ดำ', false)
    act(() => result.current.handleColorImageChange(0, 'FRONT', file(), 'TOP'))
    expect(result.current.validateStep(2)).toMatch(/ต้องมีรูปเต็มชุดด้านหน้า/)
    act(() => result.current.handleColorImageChange(0, 'FRONT', file(), 'SET'))
    expect(result.current.validateStep(2)).toBeNull()
    expect(result.current.form.colors[0].new_images.map((i) => i.piece)).toEqual(['TOP', 'SET'])
  })

  it('สินค้า set รุ่นเก่า (รูปไม่ระบุชนิด) → ต้องแก้ไขและบันทึกได้', async () => {
    mock.onGet('/brands/shop-a/products/p1').reply(200, {
      product: product({ category: 'set', colors: [{ id: 'red', name: 'แดง', hex: null, images: [image('i1', 'FRONT', { piece: null })] }] }),
    })
    const { result } = await setup('p1')
    expect(result.current.validateStep(2)).toBeNull()
  })

  it('กดข้ามขั้นผ่านแถบข้าง → หยุดที่ขั้นแรกที่ไม่ผ่าน', async () => {
    const { result } = await setup()
    fillBasics(result)
    act(() => result.current.goToStep(3))
    expect(result.current.step).toBe(2)
    expect(result.current.error).toMatch(/อย่างน้อย 1 สี/)
    act(() => result.current.goBack())
    expect(result.current).toMatchObject({ step: 1, error: '' })
  })
})

describe('ตารางไซส์อัตโนมัติ', () => {
  it('ร้านไม่มีตาราง → เติม standard ตามเพศ/หมวด และหยุดเปลี่ยนเมื่อแก้เองแล้ว', async () => {
    const { result } = await setup()
    act(() => result.current.handleGenderChange('FEMALE'))
    act(() => result.current.handleCategoryChange('dress'))
    expect(result.current.form.size_chart[0].size).toBe('F-DRESS')
    act(() => result.current.handleUpdateSizeRow(0, 'size', 'เอง'))
    act(() => result.current.handleCategoryChange('top'))
    expect(result.current.form.size_chart[0].size).toBe('เอง')
  })

  it('ร้านมีตาราง → เลือกตัวที่ตรงหมวดให้ / คัดลอกมาแก้เองได้', async () => {
    mock.onGet('/brands/shop-a/size-charts').reply(200, { charts: [chart('BOTTOM', ['bottom']), chart('TOP', ['top'])] })
    const { result } = await setup()
    act(() => result.current.handleCategoryChange('top'))
    expect(result.current.form.size_chart_id).toBe('TOP')
    act(() => result.current.handleOverrideFromChart('TOP'))
    expect(result.current.form).toMatchObject({ size_chart_id: null, size_chart: [{ size: 'TOP-top', chest: '84', waist: '' }] })
  })

  it('สร้างตารางในหน้านี้ → เลือกให้ทันที / ข้อมูลไม่ครบหรือ server ปฏิเสธ → คืนเหตุผล', async () => {
    const { result } = await setup()
    const create = async (over = {}) => {
      let out: { ok: boolean; error?: string } = { ok: false }
      await act(async () => {
        out = await result.current.createChartInline({
          name: 'N', gender: 'UNISEX', is_freesize: false, entries: [{ category: 'top', rows: [{ size: 'M', chest: '', waist: '', hips: '', length: '' }] }], ...over,
        })
      })
      return out
    }
    expect(await create({ name: ' ' })).toMatchObject({ ok: false, error: 'กรุณาตั้งชื่อตารางไซส์' })
    expect(await create({ entries: [] })).toMatchObject({ ok: false, error: 'เลือกอย่างน้อย 1 หมวดหมู่' })
    expect(await create({ entries: [{ category: 'top', rows: [] }] })).toMatchObject({ ok: false })
    expect(mock.history.post).toHaveLength(0)
    mock.onPost('/brands/shop-a/size-charts').reply(409, { message: 'ชื่อซ้ำ' })
    expect(await create()).toEqual({ ok: false, error: 'ชื่อซ้ำ' })
    mock.onPost('/brands/shop-a/size-charts').reply(201, { chart: chart('NEW', ['top']) })
    expect(await create()).toEqual({ ok: true })
    expect(result.current.form.size_chart_id).toBe('NEW')
  })
})

describe('บันทึกสินค้าใหม่', () => {
  it('ส่งข้อมูลครบ: รูปผูกกับลำดับสี, ค่าว่างในตารางเป็น null, ล้าง draft', async () => {
    mock.onPost('/brands/shop-a/products').reply(201, {})
    const { result } = await setup()
    fillBasics(result)
    act(() => result.current.handleToggleArrayField('seasons', 'summer'))
    type(result, 'price', '590')
    addColor(result, ' ดำ ')
    addColor(result, 'ขาว')
    act(() => result.current.handleColorImageChange(1, 'BACK', file()))
    expect(hasPendingDraft('shop-a')).toBe(true)

    expect(await submit(result)).toBe(true)
    const form = formOf(mock.history.post[0])
    expect(form.text('price')).toBe('590')
    expect(form.json('seasons')).toEqual(['summer'])
    expect(form.json('size_chart')).toEqual([{ size: 'U-TOP', chest: '80', waist: null, hips: null, length: null }])
    expect(form.text('size_chart_id')).toBeNull()
    expect(form.json('colors')).toEqual([{ name: 'ดำ', hex: null }, { name: 'ขาว', hex: null }])
    expect(form.raw.getAll('images')).toHaveLength(3)
    expect(form.raw.getAll('views')).toEqual(['FRONT', 'FRONT', 'BACK'])
    expect(form.raw.getAll('color_indexes')).toEqual(['0', '1', '1'])
    expect(sessionStorage.getItem(draftKey('shop-a'))).toBeNull()
  })

  it('accessories → ไม่ส่งตารางไซส์ / ใช้ตารางร้าน → ส่งแค่ id', async () => {
    mock.onGet('/brands/shop-a/size-charts').reply(200, { charts: [chart('TOP', ['top'])] })
    mock.onPost('/brands/shop-a/products').reply(201, {})
    const { result } = await setup()
    fillBasics(result)
    addColor(result, 'ดำ')
    await submit(result)
    act(() => result.current.handleCategoryChange('accessories'))
    await submit(result)
    const [withChart, accessory] = mock.history.post.map(formOf)
    expect([withChart.text('size_chart_id'), withChart.text('size_chart')]).toEqual(['TOP', null])
    expect([accessory.text('size_chart_id'), accessory.text('size_chart')]).toEqual(['', null])
  })

  it('ข้อมูลไม่ครบ → ไม่ยิง API และพาไปขั้นที่ผิด / server ปฏิเสธ → draft ยังอยู่', async () => {
    const { result } = await setup()
    fillBasics(result)
    expect(await submit(result)).toBe(false)
    expect(mock.history.post).toHaveLength(0)
    expect(result.current.step).toBe(2)

    addColor(result, 'ดำ')
    mock.onPost('/brands/shop-a/products').reply(409, { message: 'SKU ซ้ำ' })
    expect(await submit(result)).toBe(false)
    expect(result.current).toMatchObject({ error: 'SKU ซ้ำ', saving: false })
    expect(hasPendingDraft('shop-a')).toBe(true)
  })
})

describe('แก้ไขสินค้า', () => {
  const openEdit = (over = {}, route = '/') => {
    mock.onGet('/brands/shop-a/products/p1').reply(200, { product: product(over) })
    mock.onPut('/brands/shop-a/products/p1').reply(200, {})
    return setup('p1', route)
  }

  it('เติมค่าเดิม เปิดทุกขั้น และ ?step=images เปิดตรงขั้นรูป', async () => {
    const { result } = await openEdit({}, '/?step=images')
    expect(result.current).toMatchObject({ step: 2, furthestStep: 3 })
    expect(result.current.form).toMatchObject({ name: 'เสื้อเดิม', price: '590', fabric: '', size_chart: [{ size: 'M', chest: '84', waist: '' }] })
  })

  it('เปลี่ยนรูปมุมเดิม + ลบรูป → ส่ง id รูปเก่าไปลบ', async () => {
    const { result } = await openEdit()
    act(() => result.current.handleColorImageChange(0, 'FRONT', file()))
    act(() => result.current.handleRemoveExistingImage(0, 'i2'))
    expect(await submit(result)).toBe(true)
    const form = formOf(mock.history.put[0])
    expect(form.json('remove_image_ids')).toEqual(['i1', 'i2'])
    expect(form.json('remove_color_ids')).toEqual([])
    expect(form.json('colors')).toEqual([{ id: 'red', name: 'แดง', hex: '#f00' }])
  })

  it('ลบสีเดิม → ส่ง id สีไปลบ', async () => {
    const { result } = await openEdit()
    addColor(result, 'ดำ')
    act(() => result.current.handleRemoveColor(0))
    expect(await submit(result)).toBe(true)
    const form = formOf(mock.history.put[0])
    expect(form.json('remove_color_ids')).toEqual(['red'])
    expect(form.json('colors')).toEqual([{ name: 'ดำ', hex: null }])
  })

  it('ลบรูปด้านหน้าโดยไม่ใส่ใหม่ → บันทึกไม่ได้ / ลบรูปใหม่ที่เพิ่งเลือกได้', async () => {
    const { result } = await openEdit()
    act(() => result.current.handleColorImageChange(0, 'FRONT', file()))
    act(() => result.current.handleRemoveNewImage(0, 0))
    expect(await submit(result)).toBe(false)
    expect(result.current.error).toMatch(/ต้องมีรูปภาพด้านหน้า/)
  })

  it('รูปเดิมที่ยังไม่มีสี → แยกกลุ่มไว้ ไม่ถูกส่งเป็นสี', async () => {
    const { result } = await openEdit({ images: [image('old', 'FRONT', { color_id: null })] })
    expect(result.current.form.colors.map((c) => !!c.legacy)).toEqual([false, true])
    await submit(result)
    expect(formOf(mock.history.put[0]).json('colors')).toHaveLength(1)
  })

  it('กดเริ่มใหม่ → กลับไปค่าจาก DB ไม่ใช่ฟอร์มว่าง', async () => {
    const { result } = await openEdit()
    type(result, 'name', 'พิมพ์ผิด')
    act(() => result.current.handleRemoveColor(0))
    act(() => result.current.cancelWizard())
    expect(result.current.form.name).toBe('เสื้อเดิม')
    expect(result.current.removeColorIds).toEqual([])
  })
})

describe('draft', () => {
  it('ปิดหน้าแล้วกลับมา → ได้ข้อมูลและขั้นเดิม', async () => {
    const first = await setup()
    fillBasics(first.result)
    act(() => first.result.current.goNext())
    first.unmount()
    const { result } = await setup()
    expect(result.current).toMatchObject({ step: 1, form: { name: 'เสื้อใหม่', category: 'top' } })
  })

  it('ตารางที่เลือกไว้ถูกลบแล้ว → ล้างค่าและแจ้ง / draft พัง → เริ่มฟอร์มใหม่', async () => {
    sessionStorage.setItem(draftKey('shop-a'), JSON.stringify({ form: { name: 'x', size_chart_id: 'GONE', colors: [] }, remove_color_ids: [], editing_product_id: null, step: 1 }))
    const first = await setup()
    expect(first.result.current.form.size_chart_id).toBeNull()
    expect(first.result.current.error).toMatch(/ถูกลบแล้ว/)
    first.unmount()
    sessionStorage.setItem(draftKey('shop-a'), '{พัง')
    expect((await setup()).result.current.form.name).toBe('')
  })
})

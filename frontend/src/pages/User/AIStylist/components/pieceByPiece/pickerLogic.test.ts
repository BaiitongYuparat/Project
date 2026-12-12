import { describe, it, expect } from 'vitest'

import type { StylistProduct } from '../../../../../services/stylistService'
import { applyPicker, pickerReducer, zoneOf, type StylistPickerState } from './pickerLogic'
import { getStyleGuide } from './styleGuide'

// ข้อมูลทดสอบเท่านั้น — component ไม่มีสินค้าเขียนตายตัว
const make = (
  id: string,
  over: Partial<StylistProduct> = {},
): StylistProduct => ({
  id,
  brand_id: 'shopA',
  shop_name: 'A',
  name: id,
  slug: id,
  price: 100,
  category: 'top',
  images: [],
  occasions: ['Work'],
  occasion_keys: ['ทำงาน'],
  ...over,
})

const products: StylistProduct[] = [
  make('top-work', { price: 900 }),
  make('pants-work', { category: 'bottom', price: 50, brand_id: 'shopB' }),
  make('dress-date', { category: 'dress', occasions: ['Party'], occasion_keys: ['เดท'], price: 2000 }),
  make('skirt-untagged', { category: 'skirt', occasions: [], occasion_keys: [], price: 300 }),
  make('bag-work', { category: 'accessories' }),
]

const base: StylistPickerState = {
  occasion: 'ทํางาน', // นิคหิต + สระอา แบบที่ชิปในหน้าใช้
  mode: 'pick',
  category: 'all',
  shopId: 'all',
  sort: 'fit',
}

describe('เลือกทีละชิ้น — ลำดับการกรอง occasion → category → shop → sort', () => {
  it('จำนวนต่อหมวดนับจากสินค้าในโอกาสที่เลือก และเปลี่ยนตามโอกาส', () => {
    const work = applyPicker(products, base, null)
    expect(work.counts).toMatchObject({ all: 3, top: 1, bottom: 1, skirt: 1, dress: 0, outerwear: 0 })

    const date = applyPicker(products, { ...base, occasion: 'เดท' }, null)
    expect(date.counts).toMatchObject({ all: 2, top: 0, bottom: 0, skirt: 1, dress: 1 })
  })

  it('เลือกร้าน → เหลือเฉพาะสินค้าของร้านนั้น', () => {
    const { items } = applyPicker(products, { ...base, shopId: 'shopB' }, null)
    expect(items.map((p) => p.id)).toEqual(['pants-work'])
  })

  it('เรียงราคาเป็นตัวเลขจริง ไม่ใช่ string', () => {
    const asc = applyPicker(products, { ...base, sort: 'price_asc' }, null)
    expect(asc.items.map((p) => p.price)).toEqual([50, 300, 900])
    const desc = applyPicker(products, { ...base, sort: 'price_desc' }, null)
    expect(desc.items.map((p) => p.price)).toEqual([900, 300, 50])
  })

  it('ความเหมาะสม: แท็กโอกาสตรงมาก่อน และคำที่ควรเลี่ยงของหุ่นถูกดันลง', () => {
    const list = [
      make('skinny', { category: 'bottom', name: 'กางเกงสกินนี่' }),
      make('wide', { category: 'bottom', name: 'กางเกงขากว้าง' }),
      make('untagged', { category: 'bottom', occasions: [], occasion_keys: [] }),
    ]
    const { items } = applyPicker(list, base, getStyleGuide('pear'))
    expect(items.map((p) => p.id)).toEqual(['wide', 'untagged', 'skinny'])
  })

  it('กรองจนไม่เหลือ → items ว่าง', () => {
    const { items } = applyPicker(products, { ...base, category: 'dress' }, null)
    expect(items).toHaveLength(0)
  })

  it('เปลี่ยนโอกาส → category กลับเป็นทั้งหมด, ร้านที่ไม่มีของในโอกาสใหม่ → ทุกร้านค้า', () => {
    const state = { ...base, category: 'bottom' as const, shopId: 'shopB', sort: 'price_desc' as const }
    const next = pickerReducer(state, { type: 'occasion', occasion: 'เดท', products })
    expect(next).toMatchObject({ occasion: 'เดท', category: 'all', shopId: 'all', sort: 'price_desc' })
  })

  it('เปลี่ยน category ไม่แตะ shop และ sort', () => {
    const state = { ...base, shopId: 'shopA', sort: 'price_asc' as const }
    expect(pickerReducer(state, { type: 'category', category: 'top' })).toMatchObject({
      category: 'top',
      shopId: 'shopA',
      sort: 'price_asc',
    })
  })

  it('โซนไฮไลต์บนหุ่นตามหมวด', () => {
    expect(zoneOf('top')).toBe('upper')
    expect(zoneOf('skirt')).toBe('lower')
    expect(zoneOf('set')).toBe('full')
  })
})

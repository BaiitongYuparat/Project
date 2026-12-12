import { describe, it, expect } from 'vitest'

import { buildDressFormShape } from './dressFormShape'

const base = { bust: 34, waist: 27, hip: 37, bodyType: 'hourglass' }

describe('buildDressFormShape — หุ่นช่างตัด', () => {
  it('ลำตัวเป็น path เดียวและครึ่งซ้ายปิดที่แกนกลาง', () => {
    const shape = buildDressFormShape(base)

    // M เดียว = รูปทรงเดียว ไม่ใช่หลายรูปประกอบกัน
    expect(shape.bodyPath.match(/M/g)).toHaveLength(1)
    expect(shape.bodyPath.trim().endsWith('Z')).toBe(true)
    expect(shape.leftHighlightPath.startsWith(`M ${shape.cx} ${shape.y.neckTop}`)).toBe(true)
  })

  it('ค่าวัดเปลี่ยน → รัศมีและ path เปลี่ยนทันที', () => {
    const small = buildDressFormShape(base)
    const bigger = buildDressFormShape({ ...base, bust: 40, waist: 32, hip: 44 })

    expect(bigger.radii.bust).toBeGreaterThan(small.radii.bust)
    expect(bigger.radii.waist).toBeGreaterThan(small.radii.waist)
    expect(bigger.radii.hip).toBeGreaterThan(small.radii.hip)
    expect(bigger.bodyPath).not.toBe(small.bodyPath)
  })

  it('body type เปลี่ยน → รูปทรงเปลี่ยน (Pear สะโพกกว้าง, Inverted Triangle ไหล่กว้าง)', () => {
    const pear = buildDressFormShape({ ...base, bodyType: 'pear' })
    const hourglass = buildDressFormShape({ ...base, bodyType: 'hourglass' })
    const inverted = buildDressFormShape({ ...base, bodyType: 'inverted_triangle' })

    expect(pear.radii.hip).toBeGreaterThan(hourglass.radii.hip)
    expect(inverted.radii.shoulder).toBeGreaterThan(pear.radii.shoulder)
  })

  it('สายวัดใช้รัศมีของระดับนั้น และป้ายแสดงค่าเป็นนิ้ว', () => {
    const shape = buildDressFormShape(base)

    expect(shape.tapes).toHaveLength(3)
    expect(shape.tapes[0].rx).toBeCloseTo(shape.radii.bust, 1)
    expect(shape.tapes[1].rx).toBeCloseTo(shape.radii.waist, 1)
    expect(shape.tapes[2].rx).toBeCloseTo(shape.radii.hip, 1)
    expect(shape.labels.map((label) => label.value)).toEqual(['34″', '27″', '37″'])
  })

  it('ค่าวัดเป็น string จาก Decimal (Prisma) → ยังใช้ค่าจริงได้', () => {
    const shape = buildDressFormShape({
      bust: '36.50',
      waist: '28.00',
      hip: '39.25',
      bodyType: 'hourglass',
    })

    expect(shape.labels.map((label) => label.value)).toEqual(['36.5″', '28″', '39.3″'])
    expect(shape.radii.bust).toBeGreaterThan(buildDressFormShape(base).radii.bust)
  })

  it('ยังไม่มีค่าวัด → ยังสร้างหุ่นได้ แต่ป้ายไม่แสดงตัวเลขปลอม', () => {
    const shape = buildDressFormShape({ bust: null, waist: null, hip: null, bodyType: null })

    expect(shape.bodyPath.length).toBeGreaterThan(0)
    expect(shape.bodyType).toBe('unknown')
    expect(shape.labels.map((label) => label.value)).toEqual(['—', '—', '—'])
  })
})

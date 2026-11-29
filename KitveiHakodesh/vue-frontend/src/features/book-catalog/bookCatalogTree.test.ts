import { describe, expect, it } from 'vitest'
import { assignFullPaths, buildTree } from './bookCatalogTree'
import type { BookRow, CategoryRow } from '@/webview-host/queries.types'

// treeOrder is the SERVER's number (SeforimDbBookTreeOrder.cs). The frontend must not
// renumber it: these rows deliberately carry a treeOrder that contradicts folder position
// (the base text 100 sits in folder 2 but is numbered BEFORE the subfolder's book 102).
const categories: CategoryRow[] = [
  { id: 1, parentId: null, title: 'Halacha', level: 0 },
  { id: 2, parentId: 1, title: 'Tur', level: 1 },
  { id: 3, parentId: 2, title: 'Mefarshim', level: 2 },
]

function rows(): BookRow[] {
  return [
    { id: 102, categoryId: 3, title: 'Beit Yosef', treeOrder: 1 },
    { id: 100, categoryId: 2, title: 'Tur', treeOrder: 0 },
    { id: 101, categoryId: 2, title: 'Notes', treeOrder: 2 },
  ]
}

describe('assignFullPaths', () => {
  it('orders books by the server treeOrder, not by folder position', () => {
    const ordered = assignFullPaths(buildTree(categories, rows()))
    expect(ordered.map((b) => b.id)).toEqual([100, 102, 101])
  })

  it('fills parentPath from the tree', () => {
    const ordered = assignFullPaths(buildTree(categories, rows()))
    expect(ordered.find((b) => b.id === 102)?.parentPath).toBe('Halacha / Tur / Mefarshim')
    expect(ordered.find((b) => b.id === 100)?.parentPath).toBe('Halacha / Tur')
  })

  it('numbers books without a treeOrder (custom, orphaned) after the last server value', () => {
    const books = rows()
    books.push({ id: -5, categoryId: 2, title: 'Custom', treeOrder: undefined })
    books.push({ id: 900, categoryId: 4242, title: 'Orphan' })
    const ordered = assignFullPaths(buildTree(categories, books))
    expect(ordered.map((b) => b.id)).toEqual([100, 102, 101, -5, 900])
    expect(ordered.map((b) => b.treeOrder)).toEqual([0, 1, 2, 3, 4])
  })
})

describe('buildTree: additional library folders merge into the primary ones', () => {
  const cats: CategoryRow[] = [
    { id: 1, parentId: null, title: 'תנ"ך', level: 0 },
    { id: 2, parentId: 1, title: 'תורה', level: 1 },
    { id: 51_000_001, parentId: null, title: 'תנ״ך', level: 0, libraryLabel: 'אישי' },
    { id: 51_000_002, parentId: 51_000_001, title: 'תורה', level: 1, libraryLabel: 'אישי' },
    { id: 51_000_003, parentId: 51_000_001, title: 'נביאים', level: 1, libraryLabel: 'אישי' },
    { id: 51_000_009, parentId: null, title: 'רק אצלנו', level: 0, libraryLabel: 'אישי' },
  ]
  const bks: BookRow[] = [
    { id: 10, categoryId: 2, title: 'בראשית' },
    { id: 51_000_100, categoryId: 51_000_002, title: 'פירוש אישי', libraryLabel: 'אישי' },
    { id: 51_000_101, categoryId: 51_000_003, title: 'ספר בנביאים', libraryLabel: 'אישי' },
    { id: 51_000_102, categoryId: 51_000_009, title: 'ספר ייחודי', libraryLabel: 'אישי' },
  ]

  it('shows one shelf per name and keeps both libraries books in it', () => {
    const roots = buildTree(cats, bks)
    expect(roots.map((r) => r.title)).toEqual(['תנ"ך', 'רק אצלנו'])
    const tanach = roots[0]!
    expect(tanach.children.map((c) => c.title)).toEqual(['תורה', 'נביאים'])
    expect(tanach.children[0]!.books.map((b) => b.id)).toEqual([10, 51_000_100])
    expect(tanach.children[1]!.books.map((b) => b.id)).toEqual([51_000_101])
  })

  it('leaves a category that exists only in the additional library as it was', () => {
    const only = buildTree(cats, bks).find((r) => r.title === 'רק אצלנו')
    expect(only?.libraryLabel).toBe('אישי')
    expect(only?.books.map((b) => b.id)).toEqual([51_000_102])
  })

  it('keeps each book own library label (the badge)', () => {
    const tanach = buildTree(cats, bks)[0]!
    expect(tanach.children[0]!.books[1]!.libraryLabel).toBe('אישי')
  })

  it('changes nothing when there is no additional library', () => {
    const plain = buildTree(categories, rows())
    expect(plain.map((r) => r.id)).toEqual([1])
  })
})

describe('buildTree: an additional-library root "X Y" goes under the primary X / Y', () => {
  const cats: CategoryRow[] = [
    { id: 12, parentId: null, title: 'תלמוד', level: 0 },
    { id: 13, parentId: 12, title: 'בבלי', level: 1 },
    { id: 14, parentId: 13, title: 'ראשונים', level: 2 },
    { id: 20, parentId: 12, title: 'ירושלמי', level: 1 },
    { id: 51_000_080, parentId: null, title: 'תלמוד בבלי', level: 0, libraryLabel: 'אישי' },
    { id: 51_000_081, parentId: 51_000_080, title: 'ראשונים', level: 1, libraryLabel: 'אישי' },
    { id: 51_000_082, parentId: 51_000_080, title: 'מערכות ועניינים', level: 1, libraryLabel: 'אישי' },
    { id: 51_000_192, parentId: null, title: 'תלמוד ירושלמי', level: 0, libraryLabel: 'אישי' },
    { id: 51_000_300, parentId: null, title: 'תלמוד נוסף', level: 0, libraryLabel: 'אישי' },
  ]
  const bks: BookRow[] = [
    { id: 1, categoryId: 14, title: 'רשי' },
    { id: 51_000_500, categoryId: 51_000_081, title: 'ראשון אישי', libraryLabel: 'אישי' },
    { id: 51_000_501, categoryId: 51_000_082, title: 'ערך אישי', libraryLabel: 'אישי' },
    { id: 51_000_502, categoryId: 51_000_192, title: 'ירושלמי אישי', libraryLabel: 'אישי' },
  ]

  it('nests the personal Bavli and Yerushalmi roots under the one Talmud folder', () => {
    const roots = buildTree(cats, bks)
    expect(roots.map((r) => r.title)).toEqual(['תלמוד', 'תלמוד נוסף'])
    const talmud = roots[0]!
    expect(talmud.children.map((c) => c.title)).toEqual(['בבלי', 'ירושלמי'])
    const bavli = talmud.children[0]!
    expect(bavli.children.map((c) => c.title)).toEqual(['ראשונים', 'מערכות ועניינים'])
    expect(bavli.children[0]!.books.map((b) => b.id)).toEqual([1, 51_000_500])
    expect(talmud.children[1]!.books.map((b) => b.id)).toEqual([51_000_502])
  })
})

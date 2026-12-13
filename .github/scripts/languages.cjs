'use strict'
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const render = require('./render.cjs')

// Only fetch language sizes. Neither repository names nor source code are needed.
const query = `
  query($cursor: String) {
    viewer {
      databaseId
      repositories(first: 50, after: $cursor, ownerAffiliations: [OWNER],
                   isFork: false, orderBy: {field: CREATED_AT, direction: ASC}) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes {
          id owner { ... on User { databaseId } } isPrivate isFork
          languages(first: 100, orderBy: {field: SIZE, direction: DESC}) {
            totalSize edges { size node { name color } }
          }
        }
      }
    }
  }`

function fetchPage(cursor) {
  const raw = execFileSync('gh', ['api', '--hostname', 'github.com', 'graphql', '--input', '-'], {
    input: JSON.stringify({query, variables: {cursor}}),
    encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], timeout: 60000,
    maxBuffer: 8 * 1024 * 1024
  })
  const {data, errors} = JSON.parse(raw)
  assert(!errors && data.viewer.databaseId === 63064550)
  return data.viewer.repositories
}

function aggregate(read) {
  const totals = new Map()
  const seen = new Set()
  let hasPrivate = false, cursor = null, expected
  do {
    const page = read(cursor)
    expected ??= page.totalCount
    assert(expected === page.totalCount)
    for (const repo of page.nodes) {
      assert(repo.owner.databaseId === 63064550 && !repo.isFork && !seen.has(repo.id))
      seen.add(repo.id)
      hasPrivate ||= repo.isPrivate
      let sum = 0
      for (const {size, node} of repo.languages.edges) {
        const row = totals.get(node.name) || {name: node.name, color: node.color || '#8b949e', bytes: 0}
        assert(/^#[a-f0-9]{6}$/i.test(row.color) && Number.isSafeInteger(size) && size >= 0)
        row.bytes += size
        sum += size
        totals.set(row.name, row)
      }
      assert(sum === repo.languages.totalSize)
    }
    const next = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null
    assert(!page.pageInfo.hasNextPage || (next && next !== cursor && page.nodes.length))
    cursor = next
  } while (cursor)
  assert(seen.size === expected && hasPrivate)
  const rows = [...totals.values()].filter(r => r.bytes)
    .sort((a,b) => b.bytes - a.bytes || a.name.localeCompare(b.name, 'en'))
  const total = rows.reduce((sum,r) => sum + r.bytes, 0)
  assert(total > 0)
  if (rows.length > 8) {
    const rest = rows.splice(7)
    rows.push({name:'Other', color:'#8b949e', bytes:rest.reduce((sum,r) => sum + r.bytes, 0)})
  }
  return rows.map(({name,color,bytes}) => ({name,color,pct:(100 * bytes / total).toFixed(2)}))
}

function test() {
  const repo = (id, name, size) => ({
    id, isPrivate: id === 1, isFork: false, owner: {databaseId: 63064550},
    languages: {totalSize: size, edges: [{size,node:{name,color:'#abcdef'}}]}
  })
  const first = repo(1,'Kotlin',3), last = repo(2,'Java',1)
  const read = cursor => ({totalCount:2, nodes:[cursor ? last : first],
    pageInfo:{hasNextPage:!cursor, endCursor:'next'}})
  const rows = aggregate(read)
  assert.deepEqual(rows.map(r => r.pct), ['75.00','25.00'])
  for (const mode of ['dark','light']) assert(render(rows,mode).includes('75.00%'))
  first.isPrivate = false
  assert.throws(() => aggregate(read))
  first.isPrivate = true
  first.isFork = true
  assert.throws(() => aggregate(read))
  first.isFork = false
  first.languages.totalSize++
  assert.throws(() => aggregate(read))
  console.log('Language aggregation and SVG checks passed.')
}

if (process.argv[2] === '--test') {
  test()
} else {
  try {
    const rows = aggregate(fetchPage)
    for (const mode of ['dark', 'light']) {
      fs.writeFileSync('profile-assets/card-langs-' + mode + '.svg', render(rows,mode))
    }
  } catch {
    // Keep private API responses and error details out of public Actions logs.
    console.error('Cannot verify complete language data. Check GitHub access and token expiry.')
    process.exitCode = 1
  }
}

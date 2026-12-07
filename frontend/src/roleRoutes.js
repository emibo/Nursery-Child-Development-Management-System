const roleSlugs = {
  Administrator: 'administrator',
  'Head of Nursery': 'head-of-nursery',
  'Teacher': 'teacher',
  Parent: 'parent'
}

export function getRolePath(role) {
  const slug = Object.prototype.hasOwnProperty.call(roleSlugs, role) ? roleSlugs[role] : null
  return slug ? `/home/${slug}` : null
}

export function getRoleFromSlug(slug) {
  return Object.keys(roleSlugs).find(role => roleSlugs[role] === slug) || null
}

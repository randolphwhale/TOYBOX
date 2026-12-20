// A local lesson list replaces the list for that species. A fork can instead
// change just one evolution route. Always return a new map for the combined
// result so previews never rewrite the source project.
export function petLessons(project, area) {
  const learnsets = { ...project?.learnsets, ...area?.learnsets };
  const evolutions = { ...project?.evolutions };
  for (const [from, row] of Object.entries(area?.evolutions || {})) {
    evolutions[from] = { ...evolutions[from], ...row };
  }
  return { learnsets, evolutions };
}

/** The first page for whoever is signed in. */
export function homeFor(user) {
  if (!user) return "/login";
  return user.role === "admin" ? "/admin/students" : "/dashboard";
}

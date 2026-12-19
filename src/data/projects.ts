import { portfolioData } from "./portfolio.ts";

export const projects = [
  ...portfolioData.personalProjects,
  portfolioData.flagshipProject,
  ...[...portfolioData.journeyProjects].reverse(),
].map((project, index) => ({ ...project, order: index + 1 }));

export function projectPath(id: string) {
  return `/projects/${id}/`;
}

export function projectAtPath(pathname: string) {
  return projects.find((project) => {
    const path = projectPath(project.id);
    return pathname === path || pathname === path.slice(0, -1);
  }) ?? null;
}

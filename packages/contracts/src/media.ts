import type {
  PortfolioBlock,
  PortfolioBlockTranslation,
  PortfolioContent,
} from "./portfolio.ts";

export interface PortfolioMediaFile {
  id: string;
  url: string;
  type: string;
  size: number;
  updatedAt: string;
}

export function isPortfolioMediaReferenced(
  content: PortfolioContent,
  url: string,
) {
  const matches = (value: string | undefined) =>
    Boolean(value) && value?.split(/[?#]/, 1)[0] === url;
  const inBlocks = (
    blocks: readonly (PortfolioBlock | PortfolioBlockTranslation)[] | undefined,
  ) =>
    blocks?.some(
      (block) =>
        ("image" in block && matches(block.image)) ||
        ("videoUrl" in block && matches(block.videoUrl)) ||
        block.images?.some((image) => matches(image.url)),
    ) ?? false;

  return (
    [
      content.profile.heroImage,
      content.profile.ogImage,
      content.profile.resumeUrl,
      content.profile.githubUrl,
      content.profile.linkedinUrl,
    ].some(matches) ||
    content.projects.some(
      (project) =>
        [
          project.coverImage,
          project.ogImage,
          project.liveUrl,
          project.repositoryUrl,
        ].some(matches) ||
        inBlocks(project.sections) ||
        inBlocks(project.translations?.vi.sections),
    ) ||
    (content.pages ?? []).some(
      (page) =>
        matches(page.ogImage) ||
        inBlocks(page.sections) ||
        inBlocks(page.translations?.vi.sections),
    )
  );
}

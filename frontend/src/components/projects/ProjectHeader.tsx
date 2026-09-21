interface ProjectHeaderProps {
  projectId: string;
  projectName: string;
}

export default function ProjectHeader({
  projectId,
  projectName,
}: ProjectHeaderProps) {
  return (
    <header className="mb-8">
      <p className="mb-2 text-xs text-zinc-500 sm:text-sm">
        Project #{projectId}
      </p>

      <h1 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">
        {projectName}
      </h1>
    </header>
  );
}
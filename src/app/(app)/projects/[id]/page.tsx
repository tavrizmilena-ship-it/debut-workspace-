import { ProjectScreen } from './project-screen';
export const metadata = { title: 'Проект · DÉBUT Workspace' };
export default function Page({ params }: { params: { id: string } }) { return <ProjectScreen id={params.id} />; }

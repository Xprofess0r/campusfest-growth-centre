import { pageCtx, type SP } from '@/lib/page';
import { listPlans, listTasks } from '@/lib/data/repo';
import { TasksBoard } from '@/components/TasksBoard';
export default async function Tasks({ searchParams }: { searchParams: SP }) { const c = await pageCtx(searchParams); const [tasks, plans] = await Promise.all([listTasks(c.sb, c.ws), listPlans(c.sb, c.ws)]); return (<div className="space-y-4"><h1 className="text-xl font-semibold">Tasks</h1><TasksBoard tasks={tasks} plans={plans} /></div>); }

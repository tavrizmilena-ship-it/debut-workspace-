#!/bin/bash
# Builds the preview from the CURRENT app code (repo) + the preview kit, then packages it for artifact hosting.
set -e
REPO=/home/claude/debut-workspace-; KIT=$(cd "$(dirname "$0")" && pwd); D=/home/claude/demo
rm -rf $D && mkdir -p $D && cd $D
cp $REPO/package.json $REPO/tsconfig.json $REPO/tailwind.config.ts $REPO/postcss.config.mjs .
ln -s $REPO/node_modules node_modules
cp -r $REPO/src src
rm -rf src/app/api src/middleware.ts src/app/auth src/app/admin-login src/lib/supabase/admin.ts src/lib/supabase/server.ts src/lib/workspace.ts src/lib/issue-code.ts src/lib/access-codes.ts
mkdir -p src/screens src/demo
mv "src/app/(app)/overview-screen.tsx" "src/app/(app)/tasks/tasks-screen.tsx" "src/app/(app)/my-tasks/my-tasks-screen.tsx" \
   "src/app/(app)/pool/pool-screen.tsx" "src/app/(app)/projects/[id]/project-screen.tsx" "src/app/(app)/settings/team/team-manager.tsx" src/screens/
mv src/app/join/page.tsx src/screens/join-screen.tsx
rm -rf "src/app/(app)" src/app/join
cp $KIT/navigation.tsx $KIT/link.tsx $KIT/preview.tsx $KIT/seed.ts src/demo/
cp $KIT/fake-client.ts src/lib/supabase/client.ts
cp $KIT/page.tsx src/app/page.tsx; cp $KIT/layout.tsx src/app/layout.tsx; cp $KIT/next.config.mjs next.config.mjs
# routing + sign-out + join adapted to a single in-memory page
grep -rl "from 'next/navigation'\|from 'next/link'" src | grep -v src/demo/ | xargs sed -i "s#from 'next/navigation'#from '@/demo/navigation'#; s#from 'next/link'#from '@/demo/link'#"
python3 - <<'PY'
p='src/components/sidebar.tsx'; s=open(p).read()
s=s.replace('<form action="/api/auth/signout" method="post">', "<form onSubmit={(e) => { e.preventDefault(); navigate('/join'); }}>")
s=s.replace("import { cn } from '@/lib/utils';", "import { cn } from '@/lib/utils';\nimport { navigate } from '@/demo/navigation';")
open(p,'w').write(s)
p='src/screens/join-screen.tsx'; s=open(p).read()
s=s.replace("export default function JoinPage()", "export default function JoinScreen({ onJoined }: { onJoined: () => void })")
s=s.replace("      window.location.replace('/');", "      onJoined();")
import re
s=re.sub(r'<Link href="/admin-login"[^>]*>\s*Вход для админов\s*</Link>', '<span className="text-xs font-semibold text-ink-muted">Вход для админов</span>', s)
open(p,'w').write(s)
PY
npx tsc --noEmit
npx next build >/dev/null
$KIT/package.sh

import re,os
# Escanea src/lessons/m01, m02, m03… y regenera registry.ts y routes.ts.
lessons=[]
mods=sorted(d for d in os.listdir('src/lessons') if re.fullmatch(r'm\d\d',d))
for mod in mods:
    for f in sorted(os.listdir(f'src/lessons/{mod}')):
        if not f.endswith('.tsx'): continue
        src=open(f'src/lessons/{mod}/{f}').read()
        m=re.search(r"defineLesson<S>\(\{\s*id: '([^']+)',\s*module: '([^']+)',\s*slug: '([^']+)',\s*number: '[^']+',\s*title: '([^']+)'",src)
        if not m: print('NO MATCH',f); continue
        lessons.append((mod,f[:-4],m.group(1),m.group(3),m.group(4)))
imports="\n".join(f"import {mod}_{f[:2]} from './{mod}/{f}'" for mod,f,_,_,_ in lessons)
arr=", ".join(f"{mod}_{f[:2]}" for mod,f,_,_,_ in lessons)
p='src/lessons/registry.ts'
s=open(p).read()
s=re.sub(r"(import \{ MODULES, type ModuleInfo \} from './catalog'\n)(?:import .*\n)*", lambda mm: mm.group(1)+imports+"\n", s)
s=re.sub(r"export const LESSONS: Lesson<Plain>\[\] = \[.*\]", f"export const LESSONS: Lesson<Plain>[] = [{arr}]", s)
open(p,'w').write(s)
r="\n".join(f"  {{ id: '{i}', module: '{mod}', slug: '{sl}', title: {t!r} }}," for mod,_,i,sl,t in lessons)
open('src/lessons/routes.ts','w').write(f"""/** Rutas de lecciones (sin JSX, para server components): módulo + slug → id. Un test valida que coincida con el registry. */
export const ROUTES: Array<{{ id: string; module: string; slug: string; title: string }}> = [
{r}
]
""")
print(len(lessons),'lecciones')

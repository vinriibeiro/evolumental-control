"""Gera apenas referências de estudo a partir dos sumários e da numeração dos gabaritos. Requer Python 3 e pdftotext (Poppler)."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json, re, subprocess, sys

root = Path(sys.argv[1] if len(sys.argv)>1 else Path.home()/'Documentos/Gran BACEN').resolve()
folder = Path(__file__).resolve().parents[1]/'src/features/bacen'
files = sorted(root.glob('*/*.pdf'))
assert len(files) == 101, 'Confira as 11 pastas do conjunto Gran BACEN'


def read(file):
    info = subprocess.check_output(['pdfinfo',str(file)],env={'LC_ALL':'C'}).decode()
    count = int(re.search(r'Pages:\s+(\d+)',info)[1])
    raw = subprocess.check_output(['pdftotext','-f','2','-l','6','-enc','UTF-8',str(file),'-']).decode().replace('\ufeff','')
    pages = raw.split('\f')
    code, title = file.stem.split(' - ',1)
    source = file.parent.name[:2]
    key = f'{source}-{code}'
    subject = '06' if 'NIST' in title else source
    toc = []
    for page in pages:
        for line in page.splitlines():
            m = re.match(r'^(.+?)\s*(?:\.\s*){3,}(\d+)\s*$',line)
            if not m: continue
            name = re.sub(r'\s+',' ',m[1]).strip(' .')
            num = int(m[2])
            if name and 2 <= num <= count and (not toc or num>=toc[-1][0]):
                toc.append((num,name))
    assert toc, file
    def first(pattern):
        return next((n for n,t in toc if re.match(pattern,t,re.I)),None)
    questions = first('Questões de Concurso|Exercícios') or first('Quest[õã]')
    answer = first('Gabarito')
    end = (first('Resumo$|Mapas? Menta|Quest[õã]|Exercícios|Gabarito|Referências') or count)-1
    theory = [(n,t) for n,t in toc if n<=end and not re.match('Apresentação',t,re.I)]
    assert theory, (file,toc)
    # Uma unidade contém páginas inteiras. Títulos da mesma página ficam juntos.
    start = theory[0][0]
    units = []
    while start<=end:
        choices = [n for n,t in theory if start+4<=n<=start+9]
        stop = (max(choices)-1 if choices and end-start>=9 else min(start+8,end))
        names = [t for n,t in theory if start<=n<=stop]
        if not names: names = [next(t for n,t in reversed(theory) if n<=start)+' (continuação)']
        units.append(dict(start=start,end=stop,headings=names))
        start = stop+1
    # O sumário pode errar a página. Conte só os índices consecutivos, inclusive nas continuações.
    total = 0
    if answer:
        raw = subprocess.check_output(['pdftotext','-layout','-f',str(answer-1),'-l',str(min(count,answer+2)),str(file),'-']).decode()
        for offset,page in enumerate(raw.split('\f')):
            indices = sorted(int(v) for v in re.findall(r'(?<!\S)(\d{1,3})\.\s',page))
            if not indices or indices != list(range(total+1,total+1+len(indices))):
                continue
            if not total:
                if 'GABARITO' not in page.upper(): continue
                answer = answer-1+offset
            total = indices[-1]
        assert total>=4, (key,answer,total)
    book = dict(total=total,key=key,subject=subject,title=title,pages=count,questions=questions,answer=answer,units=units)
    return book

with ThreadPoolExecutor(4) as pool:
    books = list(pool.map(read,files))
subjects = {f.parent.name[:2]:f.parent.name[5:] for f in files}
catalog = dict(subjects=subjects,books=books)
index = folder/'catalog.json'
index.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n')
print(len(books),'PDFs',sum(b['pages'] for b in books),'páginas',sum(len(b['units']) for b in books),'unidades')

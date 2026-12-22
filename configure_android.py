import os,re,pathlib
site=os.environ['SITE'].rstrip('/')+'/'
base=os.environ['BASE'].rstrip('/')
if not re.fullmatch(r'https://[a-zA-Z0-9.-]+(?:/[a-zA-Z0-9._-]+)*/',site) or not re.fullmatch(r'https://[a-z0-9-]+\.supabase\.co',base):
    raise ValueError('Adresses de production invalides')
path=pathlib.Path('android/app/src/main/java/fr/stepzy/connect/Sync.kt')
text=path.read_text()
if text.count('example.invalid')!=2: raise ValueError('Utiliser une copie vierge du projet')
path.write_text(text.replace('https://example.invalid/functions/v1/stepzy',base+'/functions/v1/stepzy').replace('https://example.invalid/',site))

import shutil
shutil.copytree("docs","android/app/src/main/assets",dirs_exist_ok=True,ignore=shutil.ignore_patterns("*.apk"))

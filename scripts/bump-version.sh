#!/bin/bash
# Оновлює ?v= у посиланнях на style.css, script.js і form.js, щоб браузери не брали старий кеш.
# Запускати після зміни цих файлів, перед комітом.
set -e
cd "$(dirname "$0")/../site"
v=$(cat style.css script.js form.js | sha1sum | cut -c1-8)
find . -name index.html -not -path './admin/*' -exec sed -i -E "s#(style\.css|script\.js|form\.js)(\?v=[0-9a-z]+)?\"#\1?v=$v\"#g" {} +
echo "Версія: $v"

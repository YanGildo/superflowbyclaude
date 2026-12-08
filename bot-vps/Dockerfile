FROM denoland/deno:alpine-2.1.4
WORKDIR /app
RUN chown deno:deno /app
USER deno
COPY --chown=deno:deno bot-vps/main.ts ./main.ts
COPY --chown=deno:deno edge-dist/telegram.js ./telegram.js
# Baixa as dependências na montagem da imagem: o robô liga sem esperar download.
RUN deno cache main.ts
EXPOSE 8000
CMD ["run", "--allow-net", "--allow-env", "--allow-read", "main.ts"]

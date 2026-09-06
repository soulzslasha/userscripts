(async () => {
    const CONFIG = {
        historyMinDelay: 1300,
        historyMaxDelay: 2200,

        deleteMinDelay: 2200,
        deleteMaxDelay: 3500,

        pauseEvery: 25,
        extraPauseMin: 10000,
        extraPauseMax: 16000,

        pageSize: 100
    };

    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    const randomDelay = (min, max) =>
        Math.floor(Math.random() * (max - min + 1)) + min;

    const log = (text, color = "#5865F2") =>
        console.log(
            `%c[DeleteMyMessages] ${text}`,
            `color:${color};font-weight:bold`
        );

    try {
        if (!window.Vencord?.Webpack) {
            throw new Error(
                "Vencord.Webpack não foi encontrado. Execute pelo DevTools do Discord com Vencord carregado."
            );
        }

        const { findByProps, find } = Vencord.Webpack;



        const UserStore =
            findByProps("getCurrentUser", "getUser") ??
            findByProps("getCurrentUser");

        if (!UserStore?.getCurrentUser) {
            throw new Error("Não consegui localizar o UserStore.");
        }

        const me = UserStore.getCurrentUser();

        if (!me?.id) {
            throw new Error("Não consegui identificar sua conta.");
        }

   

        const RestAPI = find(
            m =>
                m &&
                typeof m === "object" &&
                typeof m.get === "function" &&
                typeof m.del === "function" &&
                typeof m.put === "function"
        );

        if (!RestAPI) {
            throw new Error("Não consegui localizar o RestAPI.");
        }



        const path = location.pathname
            .split("/")
            .filter(Boolean);

        if (path[0] !== "channels" || !path[2]) {
            throw new Error(
                "Abra primeiro o canal em que deseja apagar as mensagens."
            );
        }

        const channelId = path[2];

        log(`Conta: ${me.username} (${me.id})`);
        log(`Canal atual: ${channelId}`);



        const accepted = confirm(
`DELETE MY MESSAGES

Este script vai:

• percorrer o histórico do canal atual
• localizar SOMENTE mensagens enviadas por você
• apagar essas mensagens permanentemente

Conta:
${me.username}

Channel ID:
${channelId}

Deseja continuar?`
        );

        if (!accepted) {
            log("Cancelado.", "#f0b232");
            return;
        }



        window.stopDeleteMyMessages = false;

        console.log(
            "%cPara PARAR, execute:",
            "font-weight:bold;color:#ed4245"
        );

        console.log(
            "%cwindow.stopDeleteMyMessages = true",
            "font-size:16px;color:#ed4245"
        );


        log("Procurando suas mensagens...");

        let before = null;
        let scanned = 0;

        const messagesToDelete = [];

        while (!window.stopDeleteMyMessages) {

            const query = {
                limit: CONFIG.pageSize
            };

            if (before) {
                query.before = before;
            }

            let response;

            try {
                response = await RestAPI.get({
                    url: `/channels/${channelId}/messages`,
                    query,
                    retries: 5
                });
            } catch (error) {

                console.error(
                    "[DeleteMyMessages] Erro buscando histórico:",
                    error
                );

                log("Pausa de 15 segundos após erro...", "#f0b232");

                await sleep(15000);

                continue;
            }

            const messages = response?.body;

            if (!Array.isArray(messages) || messages.length === 0) {
                break;
            }

            scanned += messages.length;

            for (const message of messages) {

                if (
                    message?.author?.id === me.id &&
                    message?.id
                ) {
                    messagesToDelete.push({
                        id: message.id,
                        timestamp:
                            message.timestamp ??
                            null
                    });
                }
            }

            before = messages[messages.length - 1].id;

            log(
                `Escaneadas: ${scanned} | Suas mensagens encontradas: ${messagesToDelete.length}`,
                "#57F287"
            );

            if (messages.length < CONFIG.pageSize) {
                break;
            }

            await sleep(
                randomDelay(
                    CONFIG.historyMinDelay,
                    CONFIG.historyMaxDelay
                )
            );
        }

        if (window.stopDeleteMyMessages) {
            log("Interrompido pelo usuário.", "#f0b232");
            return;
        }

        log(
            `Busca concluída. ${messagesToDelete.length} mensagens serão apagadas.`,
            "#57F287"
        );

        if (messagesToDelete.length === 0) {
            log("Nenhuma mensagem sua encontrada.", "#57F287");
            return;
        }

     

        await sleep(3000);


        let deleted = 0;
        let failed = 0;

        for (
            let i = 0;
            i < messagesToDelete.length;
            i++
        ) {

            if (window.stopDeleteMyMessages) {
                log("Processo interrompido.", "#f0b232");
                break;
            }

            const message =
                messagesToDelete[i];

            let success = false;

            while (
                !success &&
                !window.stopDeleteMyMessages
            ) {

                try {

                    await RestAPI.del({
                        url:
                            `/channels/${channelId}/messages/${message.id}`,
                        retries: 5
                    });

                    deleted++;
                    success = true;

                    log(
                        `Apagada ${deleted}/${messagesToDelete.length}`,
                        "#57F287"
                    );

                } catch (error) {

                    const retryAfter =
                        error?.body?.retry_after ??
                        error?.retry_after ??
                        error?.response?.body?.retry_after;

                    if (retryAfter) {

                        const retryMs =
                            Math.ceil(
                                Number(retryAfter) * 1000
                            ) + 1500;

                        log(
                            `Rate limit. Aguardando ${(retryMs / 1000).toFixed(1)}s...`,
                            "#f0b232"
                        );

                        await sleep(retryMs);

                        continue;
                    }

                    console.error(
                        `[DeleteMyMessages] Falha ao apagar ${message.id}:`,
                        error
                    );

                    failed++;
                    success = true;
                }
            }



            await sleep(
                randomDelay(
                    CONFIG.deleteMinDelay,
                    CONFIG.deleteMaxDelay
                )
            );

     

            if (
                deleted > 0 &&
                deleted % CONFIG.pauseEvery === 0
            ) {

                const extraPause =
                    randomDelay(
                        CONFIG.extraPauseMin,
                        CONFIG.extraPauseMax
                    );

                log(
                    `Pausa preventiva de ${(extraPause / 1000).toFixed(1)}s...`,
                    "#5865F2"
                );

                await sleep(extraPause);
            }
        }

      

        console.log("");
        console.log(
            "%c================================",
            "color:#5865F2"
        );

        log("FINALIZADO", "#57F287");

        console.log({
            mensagensEscaneadas: scanned,
            mensagensEncontradas:
                messagesToDelete.length,
            mensagensApagadas: deleted,
            falhas: failed
        });

        console.log(
            "%c================================",
            "color:#5865F2"
        );

    } catch (error) {

        console.error(
            "[DeleteMyMessages] ERRO:",
            error
        );
    }
})();

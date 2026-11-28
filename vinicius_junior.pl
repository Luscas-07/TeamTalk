% Base de conhecimento: Carreira de Vinicius Junior
% Curso: ADS e Ciência da Computação
% Professor: Wellington Lacerda Silveira da Silva
% Grupo: 3

% 1. Informacoes pessoais
nome_completo('Vinicius Jose Paixao de Oliveira Junior').
nascimento(12, 7, 2000).
naturalidade(sao_goncalo, rio_de_janeiro).
nacionalidade(brasileira).
altura(1.76).
posicao(atacante).
posicao_principal(ponta_esquerda).
apelido(vini_jr).
apelido(malvadeza).

% 2. Trajetoria (clube, categoria, ano inicial, ano final)
trajetoria(flamengo, base, 2010, 2017).
trajetoria(flamengo, profissional, 2017, 2018).
trajetoria(real_madrid_castilla, equipe_b, 2018, 2018).
chegada(real_madrid, 2018).
primeiro_clube_profissional(flamengo).
idade_estreia_profissional(16).
idade_chegada(real_madrid, 18).
camisa(real_madrid, 7).

% 3. Clubes e paises
clube(flamengo, brasil).
clube(real_madrid_castilla, espanha).
clube(real_madrid, espanha).

% 4. Transferencia (origem, destino)
transferencia(flamengo, real_madrid).

% 5. Titulos pelo Real Madrid (clube, competicao, ano da edicao)
titulo(real_madrid, champions_league, 2022).
titulo(real_madrid, champions_league, 2024).
titulo(real_madrid, campeonato_espanhol, 2020).
titulo(real_madrid, campeonato_espanhol, 2022).
titulo(real_madrid, campeonato_espanhol, 2024).
titulo(real_madrid, supercopa_da_espanha, 2020).
titulo(real_madrid, supercopa_da_espanha, 2022).
titulo(real_madrid, supercopa_da_espanha, 2024).
titulo(real_madrid, mundial_de_clubes, 2018).
titulo(real_madrid, mundial_de_clubes, 2022).
titulo(real_madrid, supercopa_da_uefa, 2022).
titulo(real_madrid, supercopa_da_uefa, 2024).
titulo(real_madrid, copa_do_rei, 2023).
titulo(real_madrid, copa_intercontinental, 2024).

% 6. Titulos pela selecao de base
titulo_selecao(sub_15, sul_americano, 2015).
titulo_selecao(sub_17, sul_americano, 2017).

% 7. Premiacoes individuais (premio, ano da edicao)
premio(artilheiro_sul_americano_sub_17, 2017).
premio(melhor_jovem_champions_league, 2022).
premio(bola_de_ouro_mundial_de_clubes, 2022).
premio(fifpro_world_xi, 2023).
premio(artilheiro_supercopa_da_espanha, 2024).
premio(melhor_jogador_champions_league, 2024).
premio(fifa_the_best, 2024).
premio(fifpro_world_xi, 2024).
premio(bola_de_ouro_copa_intercontinental, 2024).
premio(melhor_jogador_final_intercontinental, 2024).

% 8. Selecao Brasileira
selecao(brasil).
categoria_selecao(sub_15).
categoria_selecao(sub_17).
categoria_selecao(principal).
estreia_selecao_principal(2019).
participacao(copa_america, 2021).
participacao(copa_do_mundo, 2022).
participacao(copa_america, 2024).
resultado_selecao(copa_america, 2021, vice_campeao).
sede_copa(2022, catar).
gol_na_copa(2022, coreia_do_sul).

% 9. Finais marcantes
% final(competicao, ano, adversario, gols_vini, gols_time, gols_adversario).
final(champions_league, 2022, liverpool, 1, 1, 0).
final(supercopa_da_espanha, 2024, barcelona, 3, 4, 1).
final(champions_league, 2024, borussia_dortmund, 1, 2, 0).
final(copa_intercontinental, 2024, pachuca, 1, 3, 0).

% 10. Estatisticas (clube, temporada, partidas, gols, assistencias)

% Flamengo
estatistica(flamengo, '2017', 37, 4, 1).
estatistica(flamengo, '2018', 32, 10, 4).

% Real Madrid Castilla
estatistica(real_madrid_castilla, '2018/19', 5, 4, 0).

% Real Madrid
estatistica(real_madrid, '2018/19', 31, 4, 8).
estatistica(real_madrid, '2019/20', 38, 5, 3).
estatistica(real_madrid, '2020/21', 49, 6, 4).
estatistica(real_madrid, '2021/22', 52, 22, 16).
estatistica(real_madrid, '2022/23', 55, 23, 20).
estatistica(real_madrid, '2023/24', 39, 24, 9).
estatistica(real_madrid, '2024/25', 57, 21, 15).
estatistica(real_madrid, '2025/26', 53, 22, 10).
estatistica(real_madrid, '2026/27', 13, 1, 3).

% 11. Regras simples
jogou_no_clube(Clube) :-
    clube(Clube, _).

jogou_no_pais(Pais) :-
    clube(_, Pais).

campeao(Competicao) :-
    titulo(_, Competicao, _).
campeao(Competicao) :-
    titulo_selecao(_, Competicao, _).

ganhou_premio(Premio) :-
    premio(Premio, _).

gols_temporada(Clube, Temporada, Gols) :-
    estatistica(Clube, Temporada, _, Gols, _).

assistencias_temporada(Clube, Temporada, Assistencias) :-
    estatistica(Clube, Temporada, _, _, Assistencias).

partidas_temporada(Clube, Temporada, Partidas) :-
    estatistica(Clube, Temporada, Partidas, _, _).

% 12. Regras complexas

% Conjuncao logica (E)
experiencia_internacional :-
    jogou_no_pais(brasil),
    jogou_no_pais(espanha).

campeao_e_premiado(Ano) :-
    titulo(_, _, Ano),
    premio(_, Ano).

campeao_e_melhor_do_mundo :-
    campeao(champions_league),
    ganhou_premio(fifa_the_best).

% Disjuncao logica (OU)
campeao_competicao_espanhola :-
    (campeao(campeonato_espanhol);
     campeao(copa_do_rei);
     campeao(supercopa_da_espanha)).

participou_competicao_selecao :-
    (participacao(copa_do_mundo, _);
     participacao(copa_america, _)).

campeao_mundial :-
    (campeao(mundial_de_clubes);
     campeao(copa_intercontinental)).

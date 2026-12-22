-- O gatilho que arruma a pessoa chama privado.telemovel_canonico, que a API não pode executar: sem isto, a base recusava
-- todas as mudanças feitas no Hoob. Só mexe na linha que se está a gravar, e as regras de acesso da tabela continuam a valer.
alter function privado.hoob_arrumar() security definer;

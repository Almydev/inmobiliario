package co.inmobiliaria360.repository;

import co.inmobiliaria360.domain.ReciboCaja;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReciboCajaRepository extends JpaRepository<ReciboCaja, Long> {

    @Query("""
            select r from ReciboCaja r
            join fetch r.cuentaCobro c join fetch c.inquilino t join fetch c.inmueble i
            where r.fecha between :desde and :hasta
              and (lower(t.nombre) like lower(concat('%', :q, '%'))
                   or lower(i.descripcion) like lower(concat('%', :q, '%')))
            order by r.consecutivo desc""")
    List<ReciboCaja> buscar(@Param("q") String q, @Param("desde") LocalDate desde, @Param("hasta") LocalDate hasta);

    @Query("""
            select r from ReciboCaja r
            join fetch r.cuentaCobro c join fetch c.inquilino t join fetch c.inmueble i
            where r.id = :id""")
    Optional<ReciboCaja> detalle(@Param("id") Long id);

    Optional<ReciboCaja> findByCuentaCobroId(Long cuentaCobroId);

    @Query(value = "select nextval('recibo_caja_consecutivo')", nativeQuery = true)
    long siguienteConsecutivo();
}

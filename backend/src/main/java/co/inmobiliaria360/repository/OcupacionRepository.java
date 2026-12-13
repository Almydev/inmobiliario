package co.inmobiliaria360.repository;

import co.inmobiliaria360.domain.Ocupacion;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OcupacionRepository extends JpaRepository<Ocupacion, Long> {

    @Query("select o from Ocupacion o join fetch o.inquilino where o.inmueble.id = :inmuebleId and o.fechaSalida is null")
    Optional<Ocupacion> abiertaDe(@Param("inmuebleId") Long inmuebleId);

    /** Ocupaciones abiertas de todos los inmuebles (para el listado). */
    @Query("select o from Ocupacion o where o.fechaSalida is null")
    List<Ocupacion> abiertas();

    @Query("""
            select o from Ocupacion o join fetch o.inmueble
            where o.inquilino.id = :inquilinoId and o.fechaSalida is null
            order by o.fechaIngreso""")
    List<Ocupacion> abiertasDeInquilino(@Param("inquilinoId") Long inquilinoId);

    @Query("""
            select o from Ocupacion o join fetch o.inquilino
            where o.inmueble.id = :inmuebleId
            order by o.fechaIngreso desc, o.id desc""")
    List<Ocupacion> historial(@Param("inmuebleId") Long inmuebleId);

    @Query("select max(o.fechaSalida) from Ocupacion o where o.inmueble.id = :inmuebleId")
    Optional<LocalDate> ultimaSalida(@Param("inmuebleId") Long inmuebleId);

    /** Contratos aun vigentes (sin salida) cuyo fin es hasta la fecha dada. */
    @Query("""
            select o from Ocupacion o join fetch o.inmueble join fetch o.inquilino
            where o.fechaSalida is null and o.finContrato is not null and o.finContrato <= :hasta
            order by o.finContrato""")
    List<Ocupacion> contratosQueVencenHasta(@Param("hasta") LocalDate hasta);
}
